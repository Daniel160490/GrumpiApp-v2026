from flask import Blueprint, current_app, jsonify, request
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app import db
from app.models.center import CenterModel
from app.models.student import ENERGY_TYPES, StudentModel
from app.models.student_credential import StudentCredentialModel
from app.models.student_grumpi import StudentGrumpiModel
from app.services.api_errors import APIError
from app.services.auth_service import (
    get_authenticated_admin,
    get_managed_student,
    get_managed_students_query,
    require_roles,
)
from app.services.pin_crypto import encrypt_pin
from app.services.student_service import (
    adjust_student_balances,
    apply_student_changes,
    assign_grumpi,
    evolve_grumpi,
    hash_pin,
    lock_student,
    normalize_student_payload,
)
from app.services.encargados import ENCARGADOS, validate_encargado_type
from app.services.notification_service import (
    deliver_push_notifications, queue_notification, queue_student_changes, snapshot_student,
)


admin_bp = Blueprint('admin', __name__)


@admin_bp.route('/students', methods=['GET'], strict_slashes=False)
@require_roles('profesor', 'admin')
def list_students():
    curso = request.args.get('curso')
    query = get_managed_students_query()
    if curso is not None:
        try:
            curso = int(curso)
        except ValueError:
            raise APIError(
                400,
                'VALIDATION_ERROR',
                'curso debe ser un entero entre 1 y 6.',
                {'curso': 'Valor no válido.'},
            )
        if not 1 <= curso <= 6:
            raise APIError(
                400,
                'VALIDATION_ERROR',
                'curso debe ser un entero entre 1 y 6.',
                {'curso': 'Valor no válido.'},
            )
        query = query.filter_by(curso=curso)

    students = query.order_by(StudentModel.curso, StudentModel.nombre, StudentModel.id).all()
    return jsonify({'students': [student.to_admin_dict() for student in students]}), 200


@admin_bp.route('/students', methods=['POST'], strict_slashes=False)
@require_roles('profesor', 'admin')
def create_student():
    admin = get_authenticated_admin()
    center_id = admin.center_id
    if admin.rol != 'admin':
        if center_id is None:
            raise APIError(
                403,
                'CENTER_REQUIRED',
                'Tu cuenta debe estar vinculada a un centro.',
            )
    else:
        data = request.get_json(silent=True)
        center_id = data.get('center_id') if isinstance(data, dict) else None
        if center_id is None:
            raise APIError(
                400,
                'VALIDATION_ERROR',
                'El administrador debe indicar center_id.',
            )
    if db.session.get(CenterModel, center_id) is None:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'center_id no corresponde a un centro existente.',
        )

    payload = normalize_student_payload(
        request.get_json(silent=True),
        mode='create',
    )
    payload['center_id'] = center_id
    payload['teacher_id'] = admin.id
    student = StudentModel(**payload)
    db.session.add(student)
    error = _commit_or_error('No se pudo crear el alumno.')
    if error:
        return error.to_response()
    return jsonify({'student': student.to_admin_dict()}), 201


@admin_bp.route('/students/<int:student_id>', methods=['GET'])
@require_roles('profesor', 'admin')
def get_student(student_id):
    student = get_managed_student(student_id)
    return jsonify({'student': student.to_admin_dict()}), 200


@admin_bp.route('/students/<int:student_id>', methods=['PUT'])
@require_roles('profesor', 'admin')
def replace_student(student_id):
    get_managed_student(student_id)
    student = lock_student(student_id)
    get_managed_student(student_id)

    request_data = request.get_json(silent=True)
    center_id = (
        request_data.pop('center_id', None)
        if isinstance(request_data, dict)
        else None
    )
    changes = normalize_student_payload(
        request_data,
        mode='replace',
    )
    admin = get_authenticated_admin()
    if admin.rol == 'admin' and center_id is not None:
        if db.session.get(CenterModel, center_id) is None:
            raise APIError(
                400,
                'VALIDATION_ERROR',
                'center_id no corresponde a un centro existente.',
            )
        changes['center_id'] = center_id
    previous = snapshot_student(student)
    apply_student_changes(student, changes)
    notifications = queue_student_changes(student, previous)

    error = _commit_or_error('No se pudieron guardar los cambios del alumno.')
    if error:
        return error.to_response()
    deliver_push_notifications(notifications)
    return jsonify({'student': student.to_admin_dict()}), 200


@admin_bp.route('/students/<int:student_id>', methods=['PATCH'])
@require_roles('profesor', 'admin')
def patch_student(student_id):
    get_managed_student(student_id)
    student = lock_student(student_id)
    get_managed_student(student_id)

    request_data = request.get_json(silent=True)
    center_id = (
        request_data.pop('center_id', None)
        if isinstance(request_data, dict)
        else None
    )
    changes = normalize_student_payload(
        request_data,
        mode='partial',
    )
    admin = get_authenticated_admin()
    if admin.rol == 'admin' and center_id is not None:
        if db.session.get(CenterModel, center_id) is None:
            raise APIError(
                400,
                'VALIDATION_ERROR',
                'center_id no corresponde a un centro existente.',
            )
        changes['center_id'] = center_id
    if 'energias' in changes:
        merged_energies = dict(student.energias or {})
        merged_energies.update(changes['energias'])
        changes['energias'] = {
            energy_type: merged_energies.get(energy_type, 0)
            for energy_type in ENERGY_TYPES
        }
    previous = snapshot_student(student)
    apply_student_changes(student, changes)
    notifications = queue_student_changes(student, previous)

    error = _commit_or_error('No se pudieron guardar los cambios del alumno.')
    if error:
        return error.to_response()
    deliver_push_notifications(notifications)
    return jsonify({'student': student.to_admin_dict()}), 200


@admin_bp.route('/encargados', methods=['GET'], strict_slashes=False)
@require_roles('profesor', 'admin')
def list_encargados():
    return jsonify({'encargados': list(ENCARGADOS)}), 200


@admin_bp.route('/students/<int:student_id>/encargado', methods=['PUT'])
@require_roles('profesor', 'admin')
def assign_encargado(student_id):
    student = get_managed_student(student_id)
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or set(data) != {'tipo'}:
        raise APIError(400, 'VALIDATION_ERROR', 'El cuerpo debe incluir únicamente tipo.')
    tipo = validate_encargado_type(data['tipo'])
    previous = snapshot_student(student)
    student.encargado_tipo = tipo
    student.rol_encargado = tipo is not None
    notifications = queue_student_changes(student, previous)
    error = _commit_or_error('No se pudo asignar el encargado.')
    if error:
        return error.to_response()
    deliver_push_notifications(notifications)
    return jsonify({'student': student.to_admin_dict()}), 200


@admin_bp.route('/students/<int:student_id>/adjustments', methods=['POST'])
@require_roles('profesor', 'admin')
def adjust_student(student_id):
    data = request.get_json(silent=True)
    allowed_fields = {'grumpidolares_delta', 'energias_delta'}
    if not isinstance(data, dict) or not data or set(data) - allowed_fields:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'Indica únicamente variaciones de grumpidólares o energías.',
        )
    if (
        'grumpidolares_delta' in data
        and type(data['grumpidolares_delta']) is not int
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'grumpidolares_delta debe ser un entero.',
            {'grumpidolares_delta': 'Valor no válido.'},
        )
    if (
        'energias_delta' in data
        and not isinstance(data['energias_delta'], dict)
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'energias_delta debe ser un objeto.',
            {'energias_delta': 'Valor no válido.'},
        )

    get_managed_student(student_id)
    lock_student(student_id)
    get_managed_student(student_id)
    student = adjust_student_balances(
        student_id,
        grumpidolares_delta=data.get('grumpidolares_delta'),
        energias_delta=data.get('energias_delta'),
    )
    error = _commit_or_error('No se pudieron ajustar los valores del alumno.')
    if error:
        return error.to_response()
    return jsonify({'student': student.to_admin_dict()}), 200


@admin_bp.route('/students/<int:student_id>', methods=['DELETE'])
@require_roles('profesor', 'admin')
def delete_student(student_id):
    student = get_managed_student(student_id)

    db.session.delete(student)
    error = _commit_or_error('No se pudo eliminar el alumno.')
    if error:
        return error.to_response()
    return '', 204


@admin_bp.route('/students/<int:student_id>/pin', methods=['PUT'])
@require_roles('profesor', 'admin')
def set_student_pin(student_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or set(data) != {'pin'}:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'El cuerpo debe incluir únicamente pin.',
        )

    get_managed_student(student_id)

    pin_hash = hash_pin(data['pin'])
    credential = StudentCredentialModel.query.filter_by(student_id=student_id).first()
    if credential is None:
        credential = StudentCredentialModel(
            student_id=student_id,
            pin_hash=pin_hash,
            pin_encrypted=encrypt_pin(data['pin']),
        )
        db.session.add(credential)
    else:
        credential.pin_hash = pin_hash
        credential.pin_encrypted = encrypt_pin(data['pin'])

    error = _commit_or_error('No se pudo actualizar el PIN del alumno.')
    if error:
        return error.to_response()
    return jsonify({
        'student': get_managed_student(student_id).to_admin_dict(),
    }), 200


@admin_bp.route('/students/<int:student_id>/grumpis', methods=['GET'])
@require_roles('profesor', 'admin')
def list_student_grumpis(student_id):
    get_managed_student(student_id)
    grumpis = StudentGrumpiModel.query.filter_by(
        student_id=student_id
    ).order_by(StudentGrumpiModel.id).all()
    return jsonify({'grumpis': [grumpi.to_dict() for grumpi in grumpis]}), 200


@admin_bp.route('/students/<int:student_id>/grumpis', methods=['POST'])
@require_roles('profesor', 'admin')
def assign_student_grumpi(student_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or set(data) != {'n_grumpidex'}:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'El cuerpo debe incluir únicamente n_grumpidex.',
        )

    student = get_managed_student(student_id)
    grumpi = assign_grumpi(student_id, data['n_grumpidex'])
    db.session.add(grumpi)
    notification = queue_notification(student, 'grumpi')
    error = _commit_or_error('El alumno ya tiene esta especie asignada.')
    if error:
        return error.to_response()
    deliver_push_notifications([notification])
    return jsonify({'grumpi': grumpi.to_dict()}), 201


@admin_bp.route(
    '/students/<int:student_id>/grumpis/<int:student_grumpi_id>/evolve',
    methods=['POST'],
)
@require_roles('profesor', 'admin')
def evolve_student_grumpi(student_id, student_grumpi_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or set(data) != {'target_n_grumpidex'}:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'El cuerpo debe incluir únicamente target_n_grumpidex.',
        )

    student = get_managed_student(student_id)
    grumpi = evolve_grumpi(
        student_id,
        student_grumpi_id,
        data['target_n_grumpidex'],
    )
    db.session.add(grumpi)
    notification = queue_notification(student, 'grumpi')
    error = _commit_or_error('No se pudo evolucionar el Grumpi.')
    if error:
        return error.to_response()
    deliver_push_notifications([notification])
    return jsonify({'grumpi': grumpi.to_dict()}), 200


@admin_bp.route(
    '/students/<int:student_id>/grumpis/<int:student_grumpi_id>',
    methods=['DELETE'],
)
@require_roles('profesor', 'admin')
def remove_student_grumpi(student_id, student_grumpi_id):
    get_managed_student(student_id)
    grumpi = db.session.get(StudentGrumpiModel, student_grumpi_id)
    if grumpi is None or grumpi.student_id != student_id:
        raise APIError(404, 'NOT_FOUND', 'Grumpi del alumno no encontrado.')

    db.session.delete(grumpi)
    error = _commit_or_error('No se pudo quitar el Grumpi del alumno.')
    if error:
        return error.to_response()
    return '', 204


@admin_bp.route('/students/<int:student_id>/objects', methods=['POST'])
@require_roles('profesor', 'admin')
def assign_student_objects(student_id):
    data = request.get_json(silent=True)
    if (
        not isinstance(data, dict)
        or set(data) != {'item_ids'}
        or not isinstance(data['item_ids'], list)
        or not data['item_ids']
        or any(not isinstance(item_id, str) or not item_id.strip() for item_id in data['item_ids'])
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'item_ids debe ser una lista no vacía de identificadores.',
        )

    get_managed_student(student_id)
    student = lock_student(student_id)
    get_managed_student(student_id)
    from app.services.shop_service import assign_objects_to_student
    previous = snapshot_student(student)
    assign_objects_to_student(student, data['item_ids'])
    notifications = queue_student_changes(student, previous)
    error = _commit_or_error('No se pudieron asignar los objetos.')
    if error:
        return error.to_response()
    deliver_push_notifications(notifications)
    return jsonify({'student': student.to_admin_dict()}), 200


def _commit_or_error(conflict_message):
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        current_app.logger.exception('Conflicto al guardar datos administrativos')
        return APIError(409, 'CONFLICT', conflict_message)
    except SQLAlchemyError:
        db.session.rollback()
        current_app.logger.exception('Error al guardar datos administrativos')
        return APIError(500, 'INTERNAL_ERROR', 'No se pudo completar la operación.')
    return None
