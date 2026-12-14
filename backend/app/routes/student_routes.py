from flask import Blueprint, current_app, g, jsonify, request
from sqlalchemy.exc import SQLAlchemyError

from app import db
from app.models.center import CenterModel
from app.models.student import ENERGY_TYPES, StudentModel
from app.models.student_grumpi import StudentGrumpiModel
from app.services.api_errors import APIError
from app.services.auth_service import (
    get_authenticated_admin,
    get_managed_student,
    get_managed_students_query,
    require_roles,
)
from app.services.student_service import apply_student_changes, lock_student
from app.services.notification_service import (
    deliver_push_notifications, queue_student_changes, snapshot_student,
)


student_bp = Blueprint('students', __name__)

_INPUT_ALIASES = {
    'name': 'nombre',
    'grade': 'curso',
}
_STUDENT_FIELDS = {
    'nombre',
    'curso',
    'grumpidolares',
    'energias',
    'medallas',
    'objetos',
    'rol_encargado',
}


def _validated_data(data, partial=False):
    if not isinstance(data, dict):
        return None, 'El cuerpo de la petición debe ser un objeto JSON'

    normalized = {}
    for key, value in data.items():
        field = _INPUT_ALIASES.get(key, key)
        if field not in _STUDENT_FIELDS:
            return None, 'Campo no permitido: {}'.format(key)
        if field in normalized:
            return None, 'No envíes el mismo campo más de una vez'
        normalized[field] = value

    if not partial:
        missing_fields = {'nombre', 'curso'} - normalized.keys()
        if missing_fields:
            return None, 'Faltan campos requeridos: {}'.format(
                ', '.join(sorted(missing_fields))
            )
    elif not normalized:
        return None, 'Debes proporcionar al menos un campo para actualizar'

    if 'nombre' in normalized:
        nombre = normalized['nombre']
        if not isinstance(nombre, str) or not nombre.strip() or len(nombre.strip()) > 100:
            return None, 'nombre debe ser texto de 1 a 100 caracteres'
        normalized['nombre'] = nombre.strip()

    if 'curso' in normalized:
        curso = normalized['curso']
        if type(curso) is not int or not 1 <= curso <= 6:
            return None, 'curso debe ser un número entero entre 1 y 6'

    if 'grumpidolares' in normalized:
        saldo = normalized['grumpidolares']
        if type(saldo) is not int or saldo < 0:
            return None, 'grumpidolares debe ser un número entero no negativo'

    if 'energias' in normalized:
        energias = normalized['energias']
        if not isinstance(energias, dict):
            return None, 'energias debe ser un objeto con cantidades por tipo'
        unknown_types = set(energias) - set(ENERGY_TYPES)
        if unknown_types:
            return None, 'Tipos de energía no válidos: {}'.format(
                ', '.join(sorted(unknown_types))
            )
        if any(type(amount) is not int or amount < 0 for amount in energias.values()):
            return None, 'Cada energía debe ser un número entero no negativo'
        normalized['energias'] = (
            dict(energias)
            if partial
            else {
                energy_type: energias.get(energy_type, 0)
                for energy_type in ENERGY_TYPES
            }
        )

    if 'medallas' in normalized:
        medallas = normalized['medallas']
        if (
            not isinstance(medallas, list)
            or any(type(medal) is not int or not 1 <= medal <= 9 for medal in medallas)
            or len(medallas) != len(set(medallas))
        ):
            return None, 'medallas debe ser una lista de identificadores únicos del 1 al 9'

    if 'objetos' in normalized and not isinstance(normalized['objetos'], (list, dict)):
        return None, 'objetos debe ser una lista o un objeto JSON'

    if 'rol_encargado' in normalized and type(normalized['rol_encargado']) is not bool:
        return None, 'rol_encargado debe ser true o false'

    if not partial:
        if (
            normalized.get('grumpidolares', 0) != 0
            or any(normalized.get('energias', {}).values())
            or normalized.get('medallas', [])
            or normalized.get('objetos', [])
            or normalized.get('rol_encargado', False)
        ):
            return None, (
                'Los alumnos nuevos deben empezar sin moneda, energías, '
                'medallas, objetos ni Grumpis'
            )
        normalized.update({
            'grumpidolares': 0,
            'energias': {energy_type: 0 for energy_type in ENERGY_TYPES},
            'medallas': [],
            'objetos': [],
            'rol_encargado': False,
        })

    return normalized, None


def _commit_or_error():
    try:
        db.session.commit()
        return None
    except SQLAlchemyError:
        db.session.rollback()
        current_app.logger.exception('No se pudo guardar el alumno')
        return jsonify({'error': 'No se pudo guardar el alumno'}), 500


@student_bp.route('/', methods=['GET'], strict_slashes=False)
@require_roles('profesor', 'admin')
def get_students():
    curso = request.args.get('curso', request.args.get('grade'))
    query = get_managed_students_query()
    if curso is not None:
        try:
            curso = int(curso)
        except ValueError:
            return jsonify({'error': 'curso debe ser un número entero entre 1 y 6'}), 400
        if not 1 <= curso <= 6:
            return jsonify({'error': 'curso debe ser un número entero entre 1 y 6'}), 400
        query = query.filter_by(curso=curso)
    students = query.order_by(StudentModel.id).all()
    return jsonify([student.to_admin_dict() for student in students]), 200


@student_bp.route('/<int:student_id>', methods=['GET'])
@require_roles('student', 'profesor', 'admin')
def get_student(student_id):
    principal = g.auth_principal
    if principal['role'] == 'student' and principal['principal_id'] != student_id:
        return jsonify({
            'error': {
                'code': 'FORBIDDEN',
                'message': 'No tienes permiso para consultar este perfil.',
            }
        }), 403

    if principal['role'] in ('profesor', 'admin'):
        student = get_managed_student(student_id)
    else:
        student = db.session.get(StudentModel, student_id)
    if student is None:
        return jsonify({'error': 'Alumno no encontrado'}), 404
    return jsonify(
        student.to_admin_dict() if principal['role'] in ('profesor', 'admin')
        else student.to_dict()
    ), 200


@student_bp.route('/<int:student_id>/grumpis', methods=['GET'])
@require_roles('student', 'profesor', 'admin')
def get_student_grumpis(student_id):
    principal = g.auth_principal
    if principal['role'] == 'student' and principal['principal_id'] != student_id:
        return jsonify({
            'error': {
                'code': 'FORBIDDEN',
                'message': 'No tienes permiso para consultar esta colección.',
            }
        }), 403

    if principal['role'] in ('profesor', 'admin'):
        get_managed_student(student_id)
    elif db.session.get(StudentModel, student_id) is None:
        return jsonify({'error': 'Alumno no encontrado'}), 404

    grumpis = StudentGrumpiModel.query.filter_by(
        student_id=student_id
    ).order_by(StudentGrumpiModel.id).all()
    return jsonify({'grumpis': [grumpi.to_dict() for grumpi in grumpis]}), 200


@student_bp.route('/<int:student_id>/avatar', methods=['PUT'])
@require_roles('student')
def update_avatar(student_id):
    if g.auth_principal['principal_id'] != student_id:
        raise APIError(403, 'FORBIDDEN', 'No puedes modificar el avatar de otro alumno.')
    data = request.get_json(silent=True)
    if (
        not isinstance(data, dict) or set(data) != {'avatar_id'}
        or type(data['avatar_id']) is not int or not 1 <= data['avatar_id'] <= 5
    ):
        raise APIError(400, 'VALIDATION_ERROR', 'avatar_id debe ser un entero entre 1 y 5.')
    student = db.session.get(StudentModel, student_id)
    student.avatar_id = data['avatar_id']
    result = _commit_or_error()
    if result:
        return result
    return jsonify({'student': student.to_dict()}), 200


@student_bp.route('/', methods=['POST'], strict_slashes=False)
@require_roles('profesor', 'admin')
def create_student():
    request_data = request.get_json(silent=True)
    if isinstance(request_data, dict):
        request_data = dict(request_data)
        requested_center_id = request_data.pop('center_id', None)
    else:
        requested_center_id = None
    data, error = _validated_data(request_data)
    if error:
        return jsonify({'error': error}), 400

    admin = get_authenticated_admin()
    center_id = admin.center_id
    if admin.rol != 'admin' and center_id is None:
        raise APIError(403, 'CENTER_REQUIRED', 'Tu cuenta debe estar vinculada a un centro.')
    if admin.rol == 'admin':
        center_id = requested_center_id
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
    data['center_id'] = center_id
    data['teacher_id'] = admin.id
    student = StudentModel(**data)
    db.session.add(student)
    result = _commit_or_error()
    if result:
        return result
    return jsonify({
        'message': 'Alumno creado con éxito',
        'student': student.to_admin_dict(),
    }), 201


@student_bp.route('/<int:student_id>', methods=['PUT', 'PATCH'])
@require_roles('profesor', 'admin')
def update_student(student_id):
    principal = g.auth_principal
    if principal['role'] in ('profesor', 'admin'):
        student = get_managed_student(student_id)
    else:
        student = db.session.get(StudentModel, student_id)

    data, error = _validated_data(request.get_json(silent=True), partial=True)
    if error:
        return jsonify({'error': error}), 400
    if student.teacher_id is not None:
        from app.services.classroom_service import lock_classroom
        lock_classroom(student.teacher_id)
    student = lock_student(student_id)
    get_managed_student(student_id)
    if request.method == 'PUT':
        missing_fields = _STUDENT_FIELDS - data.keys()
        if missing_fields:
            return jsonify({
                'error': 'Faltan campos requeridos: {}'.format(
                    ', '.join(sorted(missing_fields))
                )
            }), 400
        if set(data['energias']) != set(ENERGY_TYPES):
            return jsonify({
                'error': 'PUT debe incluir los nueve tipos de energía'
            }), 400
    elif 'energias' in data:
        merged_energies = dict(student.energias or {})
        merged_energies.update(data['energias'])
        data['energias'] = {
            energy_type: merged_energies.get(energy_type, 0)
            for energy_type in ENERGY_TYPES
        }

    previous = snapshot_student(student)
    apply_student_changes(student, data)
    notifications = queue_student_changes(student, previous)
    result = _commit_or_error()
    if result:
        return result
    deliver_push_notifications(notifications)
    return jsonify({'message': 'Alumno actualizado con éxito', 'student': student.to_admin_dict()}), 200


@student_bp.route('/<int:student_id>', methods=['DELETE'])
@require_roles('profesor', 'admin')
def delete_student(student_id):
    principal = g.auth_principal
    if principal['role'] in ('profesor', 'admin'):
        student = get_managed_student(student_id)
    else:
        student = db.session.get(StudentModel, student_id)

    db.session.delete(student)
    result = _commit_or_error()
    if result:
        return result
    return jsonify({'message': 'Alumno eliminado con éxito'}), 200
