from flask import Blueprint, current_app, g, jsonify, request
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app import db
from app.models.blog import utc_now
from app.models.notification import NotificationModel, PushSubscriptionModel
from app.models.student import StudentModel
from app.services.api_errors import APIError
from app.services.auth_service import require_roles
from app.services.notification_service import (
    push_config, validate_push_endpoint, validate_subscription, visible_notifications,
)


notification_bp = Blueprint('notifications', __name__)


def _student():
    return db.session.get(StudentModel, g.auth_principal['principal_id'])


def _commit():
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        current_app.logger.error('Conflicto al guardar la configuración de notificaciones')
        raise APIError(409, 'CONFLICT', 'No se pudo guardar la configuración de notificaciones.')
    except SQLAlchemyError as error:
        db.session.rollback()
        current_app.logger.error('No se pudieron guardar las notificaciones (%s)', type(error).__name__)
        raise APIError(500, 'DATABASE_ERROR', 'No se pudieron guardar las notificaciones.')


@notification_bp.route('/preferences', methods=['GET', 'PUT'])
@require_roles('student')
def preferences():
    student = _student()
    if request.method == 'PUT':
        data = request.get_json(silent=True)
        if (
            not isinstance(data, dict)
            or set(data) != {'notifications_enabled'}
            or type(data['notifications_enabled']) is not bool
        ):
            raise APIError(400, 'VALIDATION_ERROR', 'notifications_enabled debe ser booleano.')
        student.notifications_enabled = data['notifications_enabled']
        _commit()
    return jsonify({'notifications_enabled': student.notifications_enabled}), 200


@notification_bp.route('', methods=['GET', 'DELETE'], strict_slashes=False)
@require_roles('student')
def list_notifications():
    student = _student()
    if request.method == 'DELETE':
        try:
            deleted_count = NotificationModel.query.filter_by(student_id=student.id).delete(
                synchronize_session=False,
            )
        except SQLAlchemyError as error:
            db.session.rollback()
            current_app.logger.error('No se pudieron eliminar las notificaciones (%s)', type(error).__name__)
            raise APIError(500, 'DATABASE_ERROR', 'No se pudieron eliminar las notificaciones.')
        _commit()
        return jsonify({'deleted_count': deleted_count}), 200

    query = visible_notifications(student)
    limit = request.args.get('limit', '50')
    before_id = request.args.get('before_id')
    if not limit.isascii() or not limit.isdigit() or len(limit) > 3 or not 1 <= int(limit) <= 100:
        raise APIError(400, 'VALIDATION_ERROR', 'limit debe ser un entero entre 1 y 100.')
    if before_id is not None:
        if (
            not before_id.isascii() or not before_id.isdigit() or len(before_id) > 19
            or not 1 <= int(before_id) <= 9223372036854775807
        ):
            raise APIError(400, 'VALIDATION_ERROR', 'before_id debe ser un identificador válido.')
        query = query.filter(NotificationModel.id < int(before_id))
    unread_count = visible_notifications(student).filter(NotificationModel.read_at.is_(None)).count()
    limit = int(limit)
    notifications = query.order_by(NotificationModel.id.desc()).limit(limit + 1).all()
    next_before_id = notifications[limit - 1].id if len(notifications) > limit else None
    notifications = notifications[:limit]
    return jsonify({
        'notifications': [notification.to_dict() for notification in notifications],
        'unread_count': unread_count,
        'next_before_id': next_before_id,
    }), 200


@notification_bp.route('/<int:notification_id>/read', methods=['POST'], defaults={'read': True})
@notification_bp.route('/<int:notification_id>/unread', methods=['POST'], defaults={'read': False})
@require_roles('student')
def mark_read(notification_id, read):
    notification = visible_notifications(_student()).filter_by(id=notification_id).first()
    if notification is None:
        raise APIError(404, 'NOT_FOUND', 'Notificación no encontrada.')
    if read != (notification.read_at is not None):
        notification.read_at = utc_now() if read else None
        _commit()
    return jsonify({'notification': notification.to_dict()}), 200


@notification_bp.route('/<int:notification_id>', methods=['DELETE'])
@require_roles('student')
def delete_notification(notification_id):
    notification = visible_notifications(_student()).filter_by(id=notification_id).first()
    if notification is None:
        raise APIError(404, 'NOT_FOUND', 'Notificación no encontrada.')
    db.session.delete(notification)
    _commit()
    return '', 204


@notification_bp.route('/read-all', methods=['POST'])
@require_roles('student')
def mark_all_read():
    notifications = visible_notifications(_student()).filter(
        NotificationModel.read_at.is_(None),
    ).all()
    now = utc_now()
    for notification in notifications:
        notification.read_at = now
    _commit()
    return jsonify({'marked_count': len(notifications)}), 200


@notification_bp.route('/push/public-key', methods=['GET'])
@require_roles('student')
def public_key():
    _private, public, _subject = push_config()
    response = jsonify({'public_key': public})
    response.headers['Cache-Control'] = 'no-store'
    return response, 200


@notification_bp.route('/push/subscription', methods=['PUT', 'DELETE'])
@require_roles('student')
def push_subscription():
    student = _student()
    data = request.get_json(silent=True)
    if request.method == 'DELETE':
        if not isinstance(data, dict) or set(data) != {'endpoint'}:
            raise APIError(400, 'VALIDATION_ERROR', 'El cuerpo debe incluir únicamente endpoint.')
        endpoint = validate_push_endpoint(data['endpoint'])
        try:
            subscription = PushSubscriptionModel.query.filter_by(
                student_id=student.id, endpoint=endpoint,
            ).first()
        except SQLAlchemyError as error:
            db.session.rollback()
            current_app.logger.error('No se pudo consultar la suscripción push (%s)', type(error).__name__)
            raise APIError(500, 'DATABASE_ERROR', 'No se pudo consultar la suscripción push.')
        if subscription is not None:
            db.session.delete(subscription)
            _commit()
        return '', 204

    endpoint, public, auth = validate_subscription(data)
    push_config()
    try:
        subscription = PushSubscriptionModel.query.filter_by(endpoint=endpoint).first()
        if subscription is None or subscription.student_id != student.id:
            if PushSubscriptionModel.query.filter_by(student_id=student.id).count() >= 5:
                raise APIError(400, 'SUBSCRIPTION_LIMIT', 'El alumno ya tiene cinco dispositivos registrados.')
    except SQLAlchemyError as error:
        db.session.rollback()
        current_app.logger.error('No se pudo consultar la suscripción push (%s)', type(error).__name__)
        raise APIError(500, 'DATABASE_ERROR', 'No se pudo consultar la suscripción push.')
    if subscription is None:
        subscription = PushSubscriptionModel(endpoint=endpoint)
        db.session.add(subscription)
    subscription.student_id = student.id
    subscription.p256dh = public
    subscription.auth = auth
    _commit()
    return jsonify({'registered': True}), 200
