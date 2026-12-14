import base64
import binascii
import json
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

import requests
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from flask import current_app
from http_ece import ECEException
from py_vapid import Vapid, VapidException
from pywebpush import WebPushException, webpush
from sqlalchemy import and_, or_
from sqlalchemy.exc import SQLAlchemyError

from app import db
from app.models.blog import BlogPostModel
from app.models.notification import NotificationModel, PushSubscriptionModel
from app.models.student import StudentModel
from app.services.api_errors import APIError


_EVENTS = {
    'blog': ('Nueva entrada en tu blog', 'Hay una nueva entrada para tu curso.', '/blog'),
    'grumpi': ('¡Un nuevo Grumpi!', 'Has conseguido un nuevo Grumpi.', '/profile'),
    'objeto': ('¡Un nuevo objeto!', 'Has recibido objetos para tu mochila.', '/profile'),
    'encargado': ('Tu encargo del aula', 'Tu profesor te ha asignado un encargo.', '/profile'),
    'energia': ('¡Nuevas energías!', 'Has recibido nuevas energías.', '/profile'),
    'grumpidolares': ('¡Nuevos Grumpidólares!', 'Has recibido Grumpidólares.', '/profile'),
}
_PUSH_PAYLOAD = json.dumps({
    'title': 'Tienes nuevos avisos',
    'body': 'Abre la aplicación para consultar tus notificaciones.',
    'url': '/menu',
}, ensure_ascii=False)
_PUSH_HOSTS = {'fcm.googleapis.com', 'updates.push.services.mozilla.com'}


def queue_notification(student, tipo, post=None):
    if not student.notifications_enabled:
        return None
    title, message, destination = _EVENTS[tipo]
    notification = NotificationModel(
        student=student, tipo=tipo, titulo=title, mensaje=message,
        destino=destination, blog_post=post,
    )
    db.session.add(notification)
    return notification


def queue_blog_notifications(post):
    with db.session.no_autoflush:
        students = StudentModel.query.filter_by(
            teacher_id=post.teacher_id, center_id=post.center_id, curso=post.curso,
            notifications_enabled=True,
        ).all()
    return [queue_notification(student, 'blog', post) for student in students]


def _inventory_counts(inventory):
    from app.services.shop_service import inventory_counts
    return inventory_counts(inventory)


def snapshot_student(student):
    return (
        student.rol_encargado, student.encargado_tipo, _inventory_counts(student.objetos),
        dict(student.energias or {}), student.grumpidolares,
    )


def queue_student_changes(student, previous):
    old_role, old_type, old_items, old_energies, old_balance = previous
    notifications = []
    if student.rol_encargado and (
        not old_role or (student.encargado_tipo is not None and student.encargado_tipo != old_type)
    ):
        notifications.append(queue_notification(student, 'encargado'))
    new_items = _inventory_counts(student.objetos)
    if any(quantity > old_items.get(key, 0) for key, quantity in new_items.items()):
        notifications.append(queue_notification(student, 'objeto'))
    if any(quantity > old_energies.get(key, 0) for key, quantity in (student.energias or {}).items()):
        notifications.append(queue_notification(student, 'energia'))
    if student.grumpidolares > old_balance:
        notifications.append(queue_notification(student, 'grumpidolares'))
    return notifications


def visible_notifications(student):
    return NotificationModel.query.filter(
        NotificationModel.student_id == student.id,
        or_(
            NotificationModel.blog_post_id.is_(None),
            NotificationModel.blog_post.has(and_(
                BlogPostModel.teacher_id == student.teacher_id,
                BlogPostModel.center_id == student.center_id,
                BlogPostModel.curso == student.curso,
            )),
        ),
    )


def _decode_key(value, length):
    if not isinstance(value, str) or not value or len(value) > 100:
        raise ValueError('Clave no válida')
    try:
        raw = base64.b64decode(
            value + '=' * (-len(value) % 4), altchars=b'-_', validate=True,
        )
    except (ValueError, binascii.Error):
        raise ValueError('Clave no válida')
    if len(raw) != length:
        raise ValueError('Longitud de clave no válida')
    return raw


def validate_push_endpoint(endpoint):
    if (
        not isinstance(endpoint, str)
        or not endpoint.isascii()
        or len(endpoint) > 1500
        or any(character.isspace() or ord(character) < 33 for character in endpoint)
    ):
        raise APIError(400, 'VALIDATION_ERROR', 'La dirección de suscripción no es válida.')
    try:
        url = urlsplit(endpoint)
        host = url.hostname
        valid = (
            url.scheme == 'https' and host is not None
            and url.username is None and url.password is None
            and url.port in (None, 443) and not url.fragment
            and (
                host in _PUSH_HOSTS
                or host.endswith('.push.apple.com')
                or host.endswith('.notify.windows.com')
            )
        )
    except ValueError:
        valid = False
    if not valid:
        raise APIError(400, 'VALIDATION_ERROR', 'La dirección de suscripción no es válida.')
    return endpoint


def validate_subscription(data):
    if (
        not isinstance(data, dict)
        or set(data) - {'endpoint', 'keys', 'expirationTime'}
        or not {'endpoint', 'keys'} <= data.keys()
        or not isinstance(data['keys'], dict)
        or set(data['keys']) != {'p256dh', 'auth'}
        or ('expirationTime' in data and data['expirationTime'] is not None
            and (type(data['expirationTime']) not in (int, float)
                 or not 0 <= data['expirationTime'] < 10**16))
    ):
        raise APIError(400, 'VALIDATION_ERROR', 'La suscripción Web Push no es válida.')
    endpoint = validate_push_endpoint(data['endpoint'])
    try:
        public = _decode_key(data['keys']['p256dh'], 65)
        ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), public)
        auth = _decode_key(data['keys']['auth'], 16)
    except ValueError:
        raise APIError(400, 'VALIDATION_ERROR', 'Las claves Web Push no son válidas.')
    return endpoint, _encode_key(public), _encode_key(auth)


def _encode_key(value):
    return base64.urlsafe_b64encode(value).rstrip(b'=').decode('ascii')


def push_config():
    private = current_app.config.get('VAPID_PRIVATE_KEY')
    public = current_app.config.get('VAPID_PUBLIC_KEY')
    subject = current_app.config.get('VAPID_SUBJECT')
    if isinstance(private, str):
        private = ''.join(private.split())
    if isinstance(public, str):
        public = ''.join(public.split())
    if isinstance(subject, str):
        subject = subject.strip()
    if not private or not public or not isinstance(subject, str) or not (
        subject.startswith('mailto:') or subject.startswith('https://')
    ):
        raise APIError(503, 'PUSH_NOT_CONFIGURED', 'Las notificaciones push no están configuradas.')
    try:
        private_bytes = _decode_key(private, 32)
        public_bytes = _decode_key(public, 65)
        key = ec.derive_private_key(int.from_bytes(private_bytes, 'big'), ec.SECP256R1())
        derived = key.public_key().public_bytes(
            serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint,
        )
        if derived != public_bytes:
            raise ValueError('Las claves VAPID no coinciden')
        Vapid.from_string(_encode_key(private_bytes)).sign({
            'sub': subject, 'aud': 'https://fcm.googleapis.com',
        })
    except (ValueError, VapidException):
        current_app.logger.error('La configuración de claves VAPID no es válida')
        raise APIError(503, 'PUSH_NOT_CONFIGURED', 'Las notificaciones push no están configuradas.')
    return _encode_key(private_bytes), _encode_key(public_bytes), subject


class _NoRedirectSession(requests.Session):
    def __init__(self):
        super().__init__()
        self.trust_env = False

    def request(self, method, url, **kwargs):
        kwargs['allow_redirects'] = False
        return super().request(method, url, **kwargs)


def _send_one(subscription, private, subject):
    subscription_id, endpoint, public, auth = subscription
    try:
        with _NoRedirectSession() as session:
            webpush(
                subscription_info={'endpoint': endpoint, 'keys': {'p256dh': public, 'auth': auth}},
                data=_PUSH_PAYLOAD, vapid_private_key=private,
                vapid_claims={'sub': subject}, ttl=300, timeout=3,
                requests_session=session,
            )
        return subscription_id, None
    except WebPushException as error:
        status = error.response.status_code if error.response is not None else None
        return subscription_id, status or 'error'
    except (requests.RequestException, VapidException, ECEException, ValueError, TypeError):
        return subscription_id, 'error'


def deliver_push_notifications(notifications):
    notifications = [notification for notification in notifications if notification is not None]
    if not notifications:
        return
    try:
        student_ids = {notification.student_id for notification in notifications}
        subscriptions = db.session.query(PushSubscriptionModel).join(StudentModel).filter(
            PushSubscriptionModel.student_id.in_(student_ids),
            StudentModel.notifications_enabled.is_(True),
        ).all()
    except SQLAlchemyError:
        db.session.rollback()
        current_app.logger.exception('No se pudieron consultar las suscripciones push')
        return
    if not subscriptions:
        return
    try:
        private, _public, subject = push_config()
    except APIError:
        current_app.logger.warning('No se pudo enviar push: VAPID no está configurado correctamente')
        return

    tasks = []
    for subscription in subscriptions:
        try:
            validate_push_endpoint(subscription.endpoint)
        except APIError:
            current_app.logger.error('Se rechazó una suscripción push almacenada no válida')
            continue
        tasks.append((subscription.id, subscription.endpoint, subscription.p256dh, subscription.auth))
    if not tasks:
        return
    try:
        with ThreadPoolExecutor(max_workers=min(16, len(tasks))) as executor:
            results = list(executor.map(lambda task: _send_one(task, private, subject), tasks))
    except RuntimeError:
        current_app.logger.error('No se pudieron iniciar los envíos push')
        return
    expired_ids = []
    for subscription_id, error in results:
        if error in (404, 410):
            expired_ids.append(subscription_id)
        elif error is not None:
            current_app.logger.warning('No se pudo enviar una notificación push (estado: %s)', error)
    if expired_ids:
        try:
            for subscription_id, endpoint, public, auth in tasks:
                if subscription_id in expired_ids:
                    PushSubscriptionModel.query.filter_by(
                        id=subscription_id, endpoint=endpoint, p256dh=public, auth=auth,
                    ).delete(synchronize_session=False)
            db.session.commit()
        except SQLAlchemyError as error:
            db.session.rollback()
            current_app.logger.error(
                'No se pudieron eliminar las suscripciones push caducadas (%s)',
                type(error).__name__,
            )
