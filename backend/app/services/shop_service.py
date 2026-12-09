from flask import current_app
from sqlalchemy import update
from sqlalchemy.exc import SQLAlchemyError

from app import db
from app.models.student import StudentModel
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
            student.objetos = _add_shop_item(student.objetos, item)
        except APIError:
            db.session.rollback()
            raise
        db.session.commit()
        return student, dict(item)
    except SQLAlchemyError:
        db.session.rollback()
        current_app.logger.exception('No se pudo completar la compra de tienda')
        raise APIError(
            500,
            'INTERNAL_ERROR',
            'No se pudo completar la compra.',
        )


def _add_shop_item(inventory, item):
    if inventory is None:
        inventory = []
    if isinstance(inventory, dict):
        items = []
        for item_id, value in inventory.items():
            if isinstance(value, dict):
                entry = dict(value)
                entry.setdefault('id', item_id)
            else:
                entry = {'id': item_id, 'cantidad': value}
            items.append(entry)
    elif isinstance(inventory, list):
        items = [
            dict(value) if isinstance(value, dict) else value
            for value in inventory
        ]
    else:
        raise APIError(
            409,
            'INVALID_INVENTORY',
            'No se puede comprar porque el inventario del alumno no es válido.',
        )

    for index, value in enumerate(items):
        if not isinstance(value, dict) or str(value.get('id')) != item['id']:
            continue
        quantity = value.get('cantidad', 0)
        if type(quantity) is int and quantity >= 0:
            updated = dict(value)
            updated['nombre'] = item['name']
            updated['cantidad'] = quantity + 1
            items[index] = updated
            return items

    items.append({
        'id': item['id'],
        'nombre': item['name'],
        'cantidad': 1,
    })
    return items
