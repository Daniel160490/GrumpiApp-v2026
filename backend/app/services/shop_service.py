import json

from flask import current_app
from sqlalchemy import update
from sqlalchemy.exc import SQLAlchemyError

from app import db
from app.models.student import StudentModel
from app.models.student_object_acquisition import StudentObjectAcquisitionModel
from app.services.api_errors import APIError


SHOP_ITEMS = (
    {
        'id': '1',
        'name': 'Poción',
        'description': 'Restaura vitalidad de tu Grumpi.',
        'cost': 7,
        'icon': '🧪',
        'category': 'objetos',
        'color': '#e6f2ff',
    },
    {
        'id': '2',
        'name': 'Antídoto',
        'description': 'Cura estados alterados.',
        'cost': 5,
        'icon': '💊',
        'category': 'objetos',
        'color': '#fff0e6',
    },
    {
        'id': '3',
        'name': 'Despertador',
        'description': '¡No llegues tarde al combate!',
        'cost': 5,
        'icon': '⏰',
        'category': 'objetos',
        'color': '#ffe6f2',
    },
    {
        'id': '4',
        'name': 'Gafas de sol',
        'description': 'Estilo y protección contra ataques luz.',
        'cost': 5,
        'icon': '🕶️',
        'category': 'objetos',
        'color': '#e6f9ff',
    },
    {
        'id': '5',
        'name': 'Desfibrilador',
        'description': 'Revive a un Grumpi debilitado.',
        'cost': 5,
        'icon': '⚡',
        'category': 'objetos',
        'color': '#f3e6ff',
    },
    {
        'id': '6',
        'name': 'Extintor',
        'description': 'Ideal contra ataques de fuego.',
        'cost': 5,
        'icon': '🧯',
        'category': 'objetos',
        'color': '#e2e8f0',
    },
)
_SHOP_ITEMS_BY_ID = {item['id']: item for item in SHOP_ITEMS}


def serialize_inventory(inventory):
    entries = _normalize_inventory(inventory)
    result = []
    for entry in entries:
        item_id = entry.get('id')
        item = _SHOP_ITEMS_BY_ID.get(str(item_id))
        name = entry.get('nombre', entry.get('name'))
        if item:
            name = item['name']
        elif not isinstance(name, str) or not name.strip():
            name = str(item_id) if item_id is not None else None
        result.append({
            'id': str(item_id) if item_id is not None else None,
            'nombre': name,
            'cantidad': entry.get('cantidad', entry.get('quantity')),
            'descripcion': item['description'] if item else entry.get('descripcion', entry.get('description')),
            'icono': item['icon'] if item else entry.get('icono', entry.get('icon')),
        })
    return result


def inventory_counts(inventory):
    counts = {}
    for item in serialize_inventory(inventory):
        key = item['id'] or item['nombre']
        if not isinstance(key, str):
            key = json.dumps(item, sort_keys=True, ensure_ascii=False)
        amount = item['cantidad']
        amount = 1 if amount is None else amount
        if type(amount) is int and amount > 0:
            counts[key] = counts.get(key, 0) + amount
    return counts


def record_inventory_acquisitions(student, previous, current):
    old_counts = inventory_counts(previous)
    for key, quantity in inventory_counts(current).items():
        increase = quantity - old_counts.get(key, 0)
        if increase > 0:
            db.session.add(StudentObjectAcquisitionModel(
                student=student, item_key=key, quantity=increase,
            ))


def get_shop_state(student_id):
    student = db.session.get(StudentModel, student_id)
    if student is None:
        raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')
    return student


def purchase_shop_item(student_id, item_id):
    item = _SHOP_ITEMS_BY_ID.get(item_id)
    if item is None:
        raise APIError(404, 'ITEM_NOT_FOUND', 'El objeto no existe en la tienda.')

    try:
        result = db.session.execute(
            update(StudentModel)
            .where(
                StudentModel.id == student_id,
                StudentModel.grumpidolares >= item['cost'],
            )
            .values(
                grumpidolares=StudentModel.grumpidolares - item['cost']
            )
            .execution_options(synchronize_session=False)
        )
        if result.rowcount != 1:
            db.session.rollback()
            if db.session.get(StudentModel, student_id) is None:
                raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')
            raise APIError(
                400,
                'INSUFFICIENT_BALANCE',
                'No tienes suficientes Grumpidólares para comprar este objeto.',
                {'grumpidolares': 'Saldo insuficiente.'},
            )

        db.session.expire_all()
        student = db.session.get(StudentModel, student_id)
        if student is None:
            db.session.rollback()
            raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')

        try:
            from app.services.notification_service import queue_notification
            inventory = _add_shop_item(student.objetos, item)
            record_inventory_acquisitions(student, student.objetos, inventory)
            student.objetos = inventory
            notification = queue_notification(student, 'objeto')
        except APIError:
            db.session.rollback()
            raise
        db.session.commit()
        from app.services.notification_service import deliver_push_notifications
        deliver_push_notifications([notification])
        return student, dict(item)
    except SQLAlchemyError:
        db.session.rollback()
        current_app.logger.exception('No se pudo completar la compra de tienda')
        raise APIError(
            500,
            'INTERNAL_ERROR',
            'No se pudo completar la compra.',
        )


def assign_objects_to_student(student, item_ids):
    items = []
    for item_id in item_ids:
        item = _SHOP_ITEMS_BY_ID.get(item_id.strip())
        if item is None:
            raise APIError(404, 'ITEM_NOT_FOUND', 'El objeto no existe.')
        items.append(item)

    inventory = _normalize_inventory(student.objetos)
    for item in items:
        for entry in inventory:
            if str(entry.get('id')) == item['id']:
                entry['nombre'] = item['name']
                entry['cantidad'] = entry.get('cantidad', 0) + 1
                break
        else:
            inventory.append({
                'id': item['id'],
                'nombre': item['name'],
                'cantidad': 1,
            })
    record_inventory_acquisitions(student, student.objetos, inventory)
    student.objetos = inventory


def _normalize_inventory(inventory):
    if inventory is None:
        return []
    if isinstance(inventory, dict):
        result = []
        for item_id, value in inventory.items():
            entry = dict(value) if isinstance(value, dict) else {'cantidad': value}
            entry.setdefault('id', item_id)
            result.append(entry)
        return result
    if isinstance(inventory, list):
        return [
            dict(value) if isinstance(value, dict) else {
                'id': value,
                'cantidad': 1,
            }
            for value in inventory
        ]
    raise APIError(
        409,
        'INVALID_INVENTORY',
        'El inventario del alumno no es válido.',
    )


def _add_shop_item(inventory, item):
    items = _normalize_inventory(inventory)
    for entry in items:
        if str(entry.get('id')) != item['id']:
            continue
        entry['nombre'] = item['name']
        entry['cantidad'] = entry.get('cantidad', 0) + 1
        return items

    items.append({
        'id': item['id'],
        'nombre': item['name'],
        'cantidad': 1,
    })
    return items
