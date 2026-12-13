from flask import Flask, jsonify
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

db = SQLAlchemy()
limiter = Limiter(key_func=get_remote_address, default_limits=[])


def create_app(config_overrides=None):
    app = Flask(__name__)
    app.config.from_object('app.config.Config')
    if config_overrides:
        app.config.update(config_overrides)
    secret_key = app.config.get('SECRET_KEY')
    if not isinstance(secret_key, str) or len(secret_key) < 32:
        raise RuntimeError('SECRET_KEY must be configured with at least 32 characters.')

    CORS(app, resources={
        r'/api/.*': {
            'origins': app.config['CORS_ORIGINS'],
            'methods': ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
            'allow_headers': [
                'Authorization',
                'Content-Type',
                'X-Admin-Setup-Token',
            ],
            'max_age': 600,
        }
    })
    db.init_app(app)
    limiter.init_app(app)

    from app.models.admin_user import AdminUserModel
    from app.models.admin_setup_guard import AdminSetupGuardModel
    from app.models.blog import BlogPostModel, BlogReadModel
    from app.models.center import CenterModel
    from app.models.classroom import (
        ClassroomRotationEventModel, ClassroomRotationModel, CooperativeMembershipModel,
        StudentDutyHistoryModel, StudentDutyModel,
    )
    from app.models.grumpi import GrumpiModel
    from app.models.notification import NotificationModel, PushSubscriptionModel
    from app.models.student import StudentModel
    from app.models.student_credential import StudentCredentialModel
    from app.models.student_grumpi import StudentGrumpiModel
    from app.models.student_object_acquisition import StudentObjectAcquisitionModel
    from app.services.grumpi_catalog_service import seed_grumpi_catalog
    from app.services.center_service import ensure_center_relations, seed_public_centers
    from app.services.classroom_service import migrate_legacy_duties, rotate_due_classrooms

    from app.routes.admin_routes import admin_bp
    from app.routes.auth_routes import auth_bp
    from app.routes.blog_routes import blog_bp
    from app.routes.center_routes import center_bp
    from app.routes.student_routes import student_bp
    from app.routes.grumpi_routes import grumpi_bp
    from app.routes.object_routes import object_bp
    from app.routes.shop_routes import shop_bp
    from app.routes.notification_routes import notification_bp

    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(admin_bp, url_prefix='/api/admin')
    app.register_blueprint(blog_bp, url_prefix='/api/blog')
    app.register_blueprint(center_bp, url_prefix='/api/centers')
    app.register_blueprint(student_bp, url_prefix='/api/students')
    app.register_blueprint(grumpi_bp, url_prefix='/api/grumpis')
    app.register_blueprint(object_bp, url_prefix='/api/objects')
    app.register_blueprint(shop_bp, url_prefix='/api/shop')
    app.register_blueprint(notification_bp, url_prefix='/api/notifications')

    @app.get('/api/version')
    def deployment_version():
        return jsonify({'version': app.config.get('DEPLOY_VERSION')})

    from app.services.api_errors import APIError
    from app.services.auth_service import bootstrap_admin, create_professor
    import click

    @app.errorhandler(APIError)
    def handle_api_error(error):
        return error.to_response()

    @app.errorhandler(429)
    def handle_rate_limit_error(_error):
        return jsonify({
            'error': {
                'code': 'RATE_LIMITED',
                'message': 'Demasiados intentos. Espera antes de volver a intentarlo.',
            }
        }), 429

    with app.app_context():
        db.create_all()
        ensure_center_relations()
        migrate_legacy_duties()
        if db.session.get(AdminSetupGuardModel, 1) is None:
            db.session.add(AdminSetupGuardModel(id=1, lock_version=0))
            try:
                db.session.commit()
            except IntegrityError:
                db.session.rollback()
                if db.session.get(AdminSetupGuardModel, 1) is None:
                    app.logger.exception('No se pudo inicializar el bloqueo de alta de administrador')
                    raise
        bootstrap_admin(app)
        seed_grumpi_catalog()
        seed_public_centers()

    @app.cli.command('create-first-admin')
    def create_first_admin_command():
        """Create a professor/admin account interactively."""
        nombre = click.prompt('Nombre')
        email = click.prompt('Correo electrónico')
        password = click.prompt(
            'Contraseña (6 a 1024 caracteres)',
            hide_input=True,
            confirmation_prompt=True,
        )
        role = click.prompt(
            'Rol',
            type=click.Choice(['admin', 'profesor'], case_sensitive=False),
            default='admin',
        ).lower()
        center_id = click.prompt('ID de centro', type=int)

        try:
            user = create_professor(nombre, email, password, role, center_id)
        except ValueError as error:
            raise click.ClickException(str(error))
        except IntegrityError:
            raise click.ClickException('Ya existe una cuenta con ese correo.')
        click.echo(
            'ADMIN_CREATED: {} ({}, {}). Inicia sesión en /api/auth/login.'.format(
                user.email,
                user.nombre,
                user.rol,
            )
        )

    @app.cli.command('rotate-classroom-duties')
    def rotate_classroom_duties_command():
        """Rotate each classroom at most once in the current Madrid week."""
        try:
            count = rotate_due_classrooms()
        except (SQLAlchemyError, APIError) as error:
            db.session.rollback()
            app.logger.exception('No se pudo completar la rotación semanal')
            raise click.ClickException(str(error))
        click.echo('Cursos rotados: {}'.format(count))

    return app