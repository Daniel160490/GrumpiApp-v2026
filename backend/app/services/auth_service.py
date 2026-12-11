from functools import wraps
import re
import secrets

from flask import current_app, g, jsonify, request
from itsdangerous import BadSignature, URLSafeTimedSerializer
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from werkzeug.security import check_password_hash, generate_password_hash

from app import db
from app.models.admin_user import AdminUserModel
from app.models.center import CenterModel
from app.models.student import StudentModel
from app.services.api_errors import APIError


ACCESS_TOKEN_MAX_AGE = 3600
_TOKEN_SALT = 'grumpis-access-token-v1'
_EMAIL_PATTERN = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')


def create_access_token(principal_type, principal_id, role):
    serializer = URLSafeTimedSerializer(
        current_app.config['SECRET_KEY'],
        salt=_TOKEN_SALT,
    )
    return serializer.dumps({
        'principal_type': principal_type,
        'principal_id': principal_id,
        'role': role,
    })


def decode_access_token(token):
    serializer = URLSafeTimedSerializer(
        current_app.config['SECRET_KEY'],
        salt=_TOKEN_SALT,
    )
    try:
        principal = serializer.loads(token, max_age=ACCESS_TOKEN_MAX_AGE)
    except BadSignature:
        return None

    if not isinstance(principal, dict):
        return None
    principal_id = principal.get('principal_id')
    principal_type = principal.get('principal_type')
    role = principal.get('role')
    if (
        type(principal_id) is not int
        or principal_id < 1
        or principal_type not in ('admin', 'student')
        or role not in ('profesor', 'admin', 'student')
    ):
        return None
    if (principal_type == 'student') != (role == 'student'):
        return None
    return principal


def require_roles(*allowed_roles):
    def decorator(view):
        @wraps(view)
        def wrapped(*args, **kwargs):
            authorization = request.headers.get('Authorization', '')
            scheme, separator, token = authorization.partition(' ')
            if scheme.lower() != 'bearer' or not separator or not token or ' ' in token:
                return _authentication_error()

            principal = decode_access_token(token)
            if principal is None:
                return _authentication_error()

            if principal['role'] not in allowed_roles:
                return jsonify({
                    'error': {
                        'code': 'FORBIDDEN',
                        'message': 'No tienes permiso para realizar esta acción.',
                    }
                }), 403

            if principal['principal_type'] == 'admin':
                user = db.session.get(AdminUserModel, principal['principal_id'])
                if user is None or not user.activo or user.rol != principal['role']:
                    return _authentication_error()
            else:
                student = db.session.get(StudentModel, principal['principal_id'])
                if student is None:
                    return _authentication_error()

            g.auth_principal = principal
            return view(*args, **kwargs)
        return wrapped
    return decorator


def bootstrap_admin(app):
    email = app.config.get('BOOTSTRAP_ADMIN_EMAIL')
    password = app.config.get('BOOTSTRAP_ADMIN_PASSWORD')
    nombre = app.config.get('BOOTSTRAP_ADMIN_NAME', 'Administrador')

    if not email and not password:
        return
    if not email or not password:
        raise RuntimeError(
            'BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must both be configured.'
        )
    email = email.strip().lower()
    nombre = nombre.strip() if isinstance(nombre, str) else ''
    if (
        not _EMAIL_PATTERN.fullmatch(email)
        or not nombre
        or len(nombre) > 100
        or not isinstance(password, str)
        or not 6 <= len(password) <= 1024
    ):
        raise RuntimeError(
            'Bootstrap admin email/name must be valid and password must contain 6 to 1024 characters.'
        )

    created, _user = create_first_admin(
        nombre=nombre,
        email=email,
        password=password,
        role='admin',
    )
    if not created:
        app.logger.info(
            'Se omitió el administrador de bootstrap porque ya existe una cuenta de profesorado/admin.'
        )


def create_professor(nombre, email, password, role='admin', center_id=None):
    nombre = nombre.strip() if isinstance(nombre, str) else ''
    email = email.strip().lower() if isinstance(email, str) else ''
    if (
        not _EMAIL_PATTERN.fullmatch(email)
        or len(email) > 254
        or not nombre
        or len(nombre) > 100
        or not isinstance(password, str)
        or not 6 <= len(password) <= 1024
        or role not in ('profesor', 'admin')
    ):
        raise ValueError(
            'Nombre, correo, rol o contraseña no cumplen los requisitos de alta.'
        )

    if center_id is not None:
        if type(center_id) is not int or center_id < 1:
            raise ValueError('center_id debe ser un entero positivo.')
        if db.session.get(CenterModel, center_id) is None:
            raise ValueError('center_id no corresponde a un centro existente.')

    try:
        user = AdminUserModel(
            nombre=nombre,
            email=email,
            password_hash=generate_password_hash(password, method='scrypt'),
            rol=role,
            activo=True,
            center_id=center_id,
        )
        db.session.add(user)
        db.session.commit()
        return user
    except IntegrityError:
        db.session.rollback()
        current_app.logger.exception('Conflicto al crear la primera cuenta de profesorado/admin')
        raise
    except SQLAlchemyError:
        db.session.rollback()
        current_app.logger.exception('No se pudo crear la primera cuenta de profesorado/admin')
        raise


def create_first_admin(nombre, email, password, role='admin', center_id=None):
    """Backward-compatible wrapper for bootstrap and CLI creation."""
    if AdminUserModel.query.count() > 0:
        return False, None
    try:
        return True, create_professor(
            nombre,
            email,
            password,
            role,
            center_id,
        )
    except IntegrityError:
        return False, None


def get_authenticated_admin():
    admin = db.session.get(AdminUserModel, g.auth_principal['principal_id'])
    if admin is None:
        raise APIError(401, 'UNAUTHORIZED', 'La sesión no es válida.')
    return admin


def get_managed_students_query():
    admin = get_authenticated_admin()
    if admin.rol == 'admin':
        return StudentModel.query
    if admin.center_id is None:
        return StudentModel.query.filter(db.false())
    return StudentModel.query.filter(
        StudentModel.teacher_id == admin.id,
        StudentModel.center_id == admin.center_id,
    )


def get_managed_student(student_id):
    student = get_managed_students_query().filter(
        StudentModel.id == student_id
    ).first()
    if student is None:
        raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')
    return student


def generate_student_access_credentials():
    return secrets.token_urlsafe(8), secrets.token_urlsafe(32)


def verify_password(password_hash, password):
    return check_password_hash(password_hash, password)


def _authentication_error():
    return jsonify({
        'error': {
            'code': 'UNAUTHORIZED',
            'message': 'La sesión no es válida o ha caducado.',
        }
    }), 401
