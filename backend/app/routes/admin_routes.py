from flask import Blueprint, current_app, jsonify, request
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app import db
from app.models.student import ENERGY_TYPES, StudentModel
from app.models.student_credential import StudentCredentialModel
from app.models.student_grumpi import StudentGrumpiModel
from app.services.api_errors import APIError
from app.services.auth_service import require_roles
from app.services.student_service import (
    adjust_student_balances,
    assign_grumpi,
    evolve_grumpi,
    hash_pin,
    normalize_student_payload,
)


admin_bp = Blueprint('admin', __name__)


@admin_bp.route('/students', methods=['GET'], strict_slashes=False)
@require_roles('profesor', 'admin')
def list_students():
    curso = request.args.get('curso')
    query = StudentModel.query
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
    return jsonify({'students': [student.to_dict() for student in students]}), 200


@admin_bp.route('/students', methods=['POST'], strict_slashes=False)
@require_roles('profesor', 'admin')
def create_student():
    student = StudentModel(**normalize_student_payload(
        request.get_json(silent=True),
        mode='create',
    ))
    db.session.add(student)
    error = _commit_or_error('No se pudo crear el alumno.')
    if error:
        return error.to_response()
    return jsonify({'student': student.to_dict()}), 201


@admin_bp.route('/students/<int:student_id>', methods=['GET'])
@require_roles('profesor', 'admin')
def get_student(student_id):
    student = db.session.get(StudentModel, student_id)
    if student is None:
        raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')
    return jsonify({'student': student.to_dict()}), 200


@admin_bp.route('/students/<int:student_id>', methods=['PUT'])
@require_roles('profesor', 'admin')
def replace_student(student_id):
    student = db.session.get(StudentModel, student_id)
    if student is None:
        raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')

    changes = normalize_student_payload(
        request.get_json(silent=True),
        mode='replace',
    )
    for field, value in changes.items():
        setattr(student, field, value)

    error = _commit_or_error('No se pudieron guardar los cambios del alumno.')
    if error:
        return error.to_response()
    return jsonify({'student': student.to_dict()}), 200


@admin_bp.route('/students/<int:student_id>', methods=['PATCH'])
@require_roles('profesor', 'admin')
def patch_student(student_id):
    student = db.session.get(StudentModel, student_id)
    if student is None:
        raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')

    changes = normalize_student_payload(
        request.get_json(silent=True),
        mode='partial',
    )
    if 'energias' in changes:
        merged_energies = dict(student.energias or {})
        merged_energies.update(changes['energias'])
        changes['energias'] = {
            energy_type: merged_energies.get(energy_type, 0)
            for energy_type in ENERGY_TYPES
        }
    for field, value in changes.items():
        setattr(student, field, value)

    error = _commit_or_error('No se pudieron guardar los cambios del alumno.')
    if error:
        return error.to_response()
    return jsonify({'student': student.to_dict()}), 200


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

    student = adjust_student_balances(
        student_id,
        grumpidolares_delta=data.get('grumpidolares_delta'),
        energias_delta=data.get('energias_delta'),
    )
    error = _commit_or_error('No se pudieron ajustar los valores del alumno.')
    if error:
        return error.to_response()
    return jsonify({'student': student.to_dict()}), 200


@admin_bp.route('/students/<int:student_id>', methods=['DELETE'])
@require_roles('profesor', 'admin')
def delete_student(student_id):
    student = db.session.get(StudentModel, student_id)
    if student is None:
        raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')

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

    student = db.session.get(StudentModel, student_id)
    if student is None:
        raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')

    pin_hash = hash_pin(data['pin'])
    credential = StudentCredentialModel.query.filter_by(student_id=student_id).first()
    if credential is None:
        credential = StudentCredentialModel(student_id=student_id, pin_hash=pin_hash)
        db.session.add(credential)
    else:
        credential.pin_hash = pin_hash

    error = _commit_or_error('No se pudo actualizar el PIN del alumno.')
    if error:
        return error.to_response()
    return '', 204


@admin_bp.route('/students/<int:student_id>/grumpis', methods=['GET'])
@require_roles('profesor', 'admin')
def list_student_grumpis(student_id):
    if db.session.get(StudentModel, student_id) is None:
        raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')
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

    grumpi = assign_grumpi(student_id, data['n_grumpidex'])
    db.session.add(grumpi)
    error = _commit_or_error('El alumno ya tiene esta especie asignada.')
    if error:
        return error.to_response()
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

    grumpi = evolve_grumpi(
        student_id,
        student_grumpi_id,
        data['target_n_grumpidex'],
    )
    error = _commit_or_error('No se pudo evolucionar el Grumpi.')
    if error:
        return error.to_response()
    return jsonify({'grumpi': grumpi.to_dict()}), 200


@admin_bp.route(
    '/students/<int:student_id>/grumpis/<int:student_grumpi_id>',
    methods=['DELETE'],
)
@require_roles('profesor', 'admin')
def remove_student_grumpi(student_id, student_grumpi_id):
    grumpi = db.session.get(StudentGrumpiModel, student_grumpi_id)
    if grumpi is None or grumpi.student_id != student_id:
        raise APIError(404, 'NOT_FOUND', 'Grumpi del alumno no encontrado.')

    db.session.delete(grumpi)
    error = _commit_or_error('No se pudo quitar el Grumpi del alumno.')
    if error:
        return error.to_response()
    return '', 204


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
