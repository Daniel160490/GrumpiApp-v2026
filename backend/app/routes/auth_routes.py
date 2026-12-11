import re
import secrets

from flask import Blueprint, current_app, jsonify, request
from flask_limiter.util import get_remote_address
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app import db, limiter
from app.models.admin_user import AdminUserModel
from app.models.student import StudentModel
from app.models.student_credential import StudentCredentialModel
from app.services.api_errors import APIError
from app.services.auth_service import (
    ACCESS_TOKEN_MAX_AGE,
    create_access_token,
    create_professor,
    verify_password,
)
from app.services.student_service import validate_pin_format


auth_bp = Blueprint('auth', __name__)
_EMAIL_PATTERN = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')


@auth_bp.route('/login', methods=['POST'])
@limiter.limit('5 per 15 minutes')
def admin_login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or set(data) != {'email', 'password'}:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'El cuerpo debe incluir email y password.',
        )

    email = data['email']
    password = data['password']
    if (
        not isinstance(email, str)
        or not _EMAIL_PATTERN.fullmatch(email.strip())
        or len(email.strip()) > 254
        or not isinstance(password, str)
        or not password
        or len(password) > 1024
    ):
        raise APIError(400, 'VALIDATION_ERROR', 'Las credenciales no tienen un formato válido.')

    user = AdminUserModel.query.filter_by(email=email.strip().lower()).first()
    if user is None or not user.activo or not verify_password(user.password_hash, password):
        raise APIError(401, 'UNAUTHORIZED', 'Email o contraseña incorrectos.')

    token = create_access_token('admin', user.id, user.rol)
    return jsonify({
        'access_token': token,
        'token_type': 'Bearer',
        'expires_in': ACCESS_TOKEN_MAX_AGE,
        'user': user.to_dict(),
    }), 200


@auth_bp.route('/setup-status', methods=['GET'])
@limiter.limit('60 per minute')
def setup_status():
    return jsonify({
        'has_admin': AdminUserModel.query.count() > 0,
    }), 200


@auth_bp.route('/setup-admin', methods=['POST'])
@limiter.limit('5 per hour')
def setup_admin():
    setup_code = current_app.config.get('ADMIN_SETUP_CODE')
    if not isinstance(setup_code, str) or not setup_code:
        raise APIError(
            503,
            'SETUP_DISABLED',
            'La configuración inicial no está habilitada en este servidor.',
        )

    provided_code = request.headers.get('X-Admin-Setup-Token', '')
    if not secrets.compare_digest(
        provided_code.encode('utf-8'),
        setup_code.encode('utf-8'),
    ):
        raise APIError(
            403,
            'SETUP_TOKEN_INVALID',
            'El token de configuración no es válido.',
        )

    data = request.get_json(silent=True)
    required_fields = {'nombre', 'email', 'password', 'rol'}
    if (
        not isinstance(data, dict)
        or not required_fields <= set(data)
        or set(data) - required_fields - {'center_id'}
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'El cuerpo debe incluir nombre, email, password y rol.',
        )

    nombre = data['nombre']
    email = data['email']
    password = data['password']
    role = 'profesor'
    center_id = data.get('center_id')
    if (
        not isinstance(nombre, str)
        or not nombre.strip()
        or len(nombre.strip()) > 100
        or not isinstance(email, str)
        or not _EMAIL_PATTERN.fullmatch(email.strip())
        or len(email.strip()) > 254
        or not isinstance(password, str)
        or not 6 <= len(password) <= 1024
        or data['rol'] not in ('profesor', 'admin')
        or center_id is None
        or (
            center_id is not None
            and (type(center_id) is not int or center_id < 1)
        )
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'Los datos de la primera cuenta no cumplen los requisitos.',
        )

    if AdminUserModel.query.filter_by(email=email.strip().lower()).first() is not None:
        raise APIError(
            409,
            'ADMIN_CONFLICT',
            'Ya existe una cuenta con ese correo.',
        )

    try:
        user = create_professor(
            nombre=nombre,
            email=email,
            password=password,
            role=role,
            center_id=center_id,
        )
    except ValueError as error:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            str(error),
        )
    except IntegrityError:
        db.session.rollback()
        raise APIError(
            409,
            'ADMIN_CONFLICT',
            'Ya existe una cuenta con ese correo.',
        )
    except (RuntimeError, SQLAlchemyError):
        current_app.logger.exception('No se pudo completar la configuración inicial')
        raise APIError(
            500,
            'INTERNAL_ERROR',
            'No se pudo completar la configuración inicial.',
        )

    return jsonify({
        'access_token': create_access_token('admin', user.id, user.rol),
        'token_type': 'Bearer',
        'expires_in': ACCESS_TOKEN_MAX_AGE,
        'user': user.to_dict(),
    }), 201


@auth_bp.route('/students', methods=['GET'])
@limiter.limit('60 per minute')
def list_login_students():
    curso = request.args.get('curso')
    center_id = request.args.get('center_id')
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
    if center_id is not None:
        try:
            center_id = int(center_id)
        except ValueError:
            raise APIError(
                400,
                'VALIDATION_ERROR',
                'center_id debe ser un entero positivo.',
            )
        if center_id < 1:
            raise APIError(
                400,
                'VALIDATION_ERROR',
                'center_id debe ser un entero positivo.',
            )
        query = query.filter_by(center_id=center_id)

    students = query.order_by(StudentModel.curso, StudentModel.nombre, StudentModel.id).all()
    return jsonify({
        'students': [
            {
                'id': student.id,
                'nombre': student.nombre,
                'curso': student.curso,
                'center_id': student.center_id,
            }
            for student in students
        ]
    }), 200


def _student_login_rate_key():
    data = request.get_json(silent=True)
    student_id = data.get('student_id', 'unknown') if isinstance(data, dict) else 'unknown'
    return '{}:{}'.format(get_remote_address(), student_id)


@auth_bp.route('/students/quick-login', methods=['POST'])
@limiter.limit('5 per 15 minutes', key_func=_student_login_rate_key)
def student_quick_login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or set(data) != {'student_id', 'pin'}:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'El cuerpo debe incluir student_id y pin.',
        )

    student_id = data['student_id']
    if type(student_id) is not int or student_id < 1:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'student_id debe ser un entero positivo.',
            {'student_id': 'Valor no válido.'},
        )
    validate_pin_format(data['pin'])

    student = db.session.get(StudentModel, student_id)
    credential = (
        StudentCredentialModel.query.filter_by(student_id=student_id).first()
        if student is not None
        else None
    )
    if student is None or credential is None or not verify_password(credential.pin_hash, data['pin']):
        raise APIError(401, 'UNAUTHORIZED', 'ID de alumno o PIN incorrectos.')

    token = create_access_token('student', student.id, 'student')
    return jsonify({
        'access_token': token,
        'token_type': 'Bearer',
        'expires_in': ACCESS_TOKEN_MAX_AGE,
        'student': student.to_dict(),
    }), 200


@auth_bp.route('/students/link-login', methods=['POST'])
@limiter.limit('5 per 15 minutes', key_func=_student_login_rate_key)
def student_link_login():
    data = request.get_json(silent=True)
    if (
        not isinstance(data, dict)
        or set(data) - {'student_id', 'access_token', 'pin', 'access_code'}
        or not {'student_id', 'access_token'} <= set(data)
        or not ({'pin'} <= set(data) or {'access_code'} <= set(data))
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'El cuerpo debe incluir student_id, access_token y pin o access_code.',
        )

    student_id = data['student_id']
    access_token = data['access_token']
    access_code = data.get('access_code')
    pin = data.get('pin')
    if (
        type(student_id) is not int
        or student_id < 1
        or not isinstance(access_token, str)
        or not access_token
        or (
            access_code is not None
            and (not isinstance(access_code, str) or not access_code)
        )
        or (
            pin is not None
            and (not isinstance(pin, str) or not pin)
        )
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'Los datos del enlace no tienen un formato válido.',
        )

    if pin is not None:
        validate_pin_format(pin)

    student = db.session.get(StudentModel, student_id)
    credential = (
        StudentCredentialModel.query.filter_by(student_id=student_id).first()
        if student is not None
        else None
    )
    valid_link = (
        student is not None
        and secrets.compare_digest(student.access_token or '', access_token)
    )
    valid_code = (
        access_code is not None
        and secrets.compare_digest(student.access_code or '', access_code)
    )
    valid_pin = (
        pin is not None
        and credential is not None
        and verify_password(credential.pin_hash, pin)
    )
    if not valid_link or not (valid_code or valid_pin):
        raise APIError(
            401,
            'UNAUTHORIZED',
            'El enlace, el PIN o el código del alumno no es válido.',
        )

    token = create_access_token('student', student.id, 'student')
    return jsonify({
        'access_token': token,
        'token_type': 'Bearer',
        'expires_in': ACCESS_TOKEN_MAX_AGE,
        'student': student.to_dict(),
    }), 200
