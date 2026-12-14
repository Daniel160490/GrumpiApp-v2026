import base64
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from pywebpush import WebPushException
from requests import Response
from sqlalchemy import inspect
from sqlalchemy.exc import SQLAlchemyError

from app import create_app, db
from app.models.center import CenterModel
from app.models.notification import NotificationModel, PushSubscriptionModel
from app.models.student import ENERGY_TYPES, StudentModel
from app.services.auth_service import create_access_token, create_professor


def encode(value):
    return base64.urlsafe_b64encode(value).rstrip(b'=').decode('ascii')


def keys():
    private = ec.generate_private_key(ec.SECP256R1())
    public = private.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint,
    )
    return encode(private.private_numbers().private_value.to_bytes(32, 'big')), encode(public)


class NotificationsTest(unittest.TestCase):
    def setUp(self):
        private, public = keys()
        self.app = create_app({
            'TESTING': True,
            'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
            'SQLALCHEMY_DATABASE_URI': 'sqlite://',
            'RATELIMIT_STORAGE_URI': 'memory://',
            'VAPID_PRIVATE_KEY': private,
            'VAPID_PUBLIC_KEY': public,
            'VAPID_SUBJECT': 'mailto:test@example.test',
            'DEPLOY_VERSION': 'test-version',
        })
        self.client = self.app.test_client()
        self.public_key = public
        _private, subscription_key = keys()
        self.subscription = {
            'endpoint': 'https://fcm.googleapis.com/fcm/send/test-token',
            'expirationTime': None,
            'keys': {'p256dh': subscription_key, 'auth': encode(b'0123456789abcdef')},
        }
        with self.app.app_context():
            centers = CenterModel.query.order_by(CenterModel.id).limit(2).all()
            teacher = create_professor('Uno', 'uno@example.test', 'password', 'profesor', centers[0].id)
            other = create_professor('Dos', 'dos@example.test', 'password', 'profesor', centers[0].id)
            students = [
                StudentModel(nombre='Alumno', curso=3, teacher_id=teacher.id, center_id=centers[0].id),
                StudentModel(nombre='Otro curso', curso=4, teacher_id=teacher.id, center_id=centers[0].id),
                StudentModel(nombre='Otro profesor', curso=3, teacher_id=other.id, center_id=centers[0].id),
                StudentModel(nombre='Otro centro', curso=3, teacher_id=teacher.id, center_id=centers[1].id),
                StudentModel(nombre='Compañero', curso=3, teacher_id=teacher.id, center_id=centers[0].id),
            ]
            db.session.add_all(students)
            db.session.commit()
            self.ids = [student.id for student in students]
            self.teacher = self.headers('admin', teacher.id, 'profesor')
            self.other_teacher = self.headers('admin', other.id, 'profesor')
            self.students = [self.headers('student', student.id, 'student') for student in students]

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    @staticmethod
    def headers(principal_type, principal_id, role):
        return {'Authorization': 'Bearer ' + create_access_token(principal_type, principal_id, role)}

    def notifications(self, headers=None):
        response = self.client.get('/api/notifications', headers=headers or self.students[0])
        self.assertEqual(response.status_code, 200)
        return response.json

    def create_post(self, course=3):
        return self.client.post('/api/blog/posts', json={
            'curso': course, 'titulo': 'Entrada', 'descripcion': 'Descripción',
        }, headers=self.teacher)

    def set_preference(self, enabled, headers=None):
        return self.client.put('/api/notifications/preferences', json={
            'notifications_enabled': enabled,
        }, headers=headers or self.students[0])

    def test_preferences_default_to_on_are_private_and_suppress_new_events(self):
        self.assertEqual(self.client.get('/api/version').json, {'version': 'test-version'})
        profile = self.client.get('/api/students/{}'.format(self.ids[0]), headers=self.students[0])
        self.assertTrue(profile.json['notifications_enabled'])
        self.assertEqual(self.client.get('/api/notifications/preferences').status_code, 401)
        self.assertEqual(self.client.get('/api/notifications', headers=self.teacher).status_code, 403)
        for value in (None, 0, 'true', [], {}):
            self.assertEqual(self.set_preference(value).status_code, 400)
        self.assertEqual(self.set_preference(False).json, {'notifications_enabled': False})
        self.assertEqual(self.create_post().status_code, 201)
        self.assertEqual(self.notifications()['notifications'], [])
        self.assertEqual(self.notifications(self.students[4])['unread_count'], 1)
        self.assertEqual(self.client.get(
            '/api/blog/student/unread', headers=self.students[0],
        ).json['unread_count'], 1)
        self.assertEqual(self.set_preference(True).status_code, 200)
        self.assertEqual(self.notifications()['notifications'], [])
        self.assertEqual(self.create_post().status_code, 201)
        self.assertEqual(self.notifications()['unread_count'], 1)

    def test_blog_scope_reading_course_changes_and_deletion(self):
        post = self.create_post().json['post']
        own = self.notifications()
        self.assertEqual(own['unread_count'], 1)
        self.assertEqual(own['notifications'][0]['tipo'], 'blog')
        self.assertEqual(own['notifications'][0]['blog_post_id'], post['id'])
        self.assertEqual(self.notifications(self.students[1])['unread_count'], 0)
        self.assertEqual(self.notifications(self.students[2])['unread_count'], 0)
        self.assertEqual(self.notifications(self.students[3])['unread_count'], 0)
        notification_id = own['notifications'][0]['id']
        path = '/api/notifications/{}/read'.format(notification_id)
        self.assertEqual(self.client.post(path, headers=self.students[4]).status_code, 404)
        self.assertTrue(self.client.post(path, headers=self.students[0]).json['notification']['leida'])
        self.assertEqual(self.client.post(path, headers=self.students[0]).status_code, 200)
        self.assertEqual(self.notifications()['unread_count'], 0)
        with self.app.app_context():
            student = db.session.get(StudentModel, self.ids[0])
            student.curso = 4
            db.session.commit()
        self.assertEqual(self.notifications()['notifications'], [])
        self.assertEqual(self.client.post(path, headers=self.students[0]).status_code, 404)
        with self.app.app_context():
            student = db.session.get(StudentModel, self.ids[0])
            student.curso = 3
            db.session.commit()
        post_path = '/api/blog/posts/{}'.format(post['id'])
        self.assertEqual(self.client.patch(post_path, json={'titulo': 'Cambio'}, headers=self.teacher).status_code, 200)
        self.assertEqual(len(self.notifications()['notifications']), 1)
        self.assertEqual(self.client.patch(post_path, json={'curso': 4}, headers=self.teacher).status_code, 200)
        self.assertEqual(self.notifications()['notifications'], [])
        self.assertEqual(self.notifications(self.students[1])['unread_count'], 1)
        self.assertEqual(self.client.delete(post_path, headers=self.teacher).status_code, 204)
        self.assertEqual(self.notifications(self.students[1])['notifications'], [])

    def test_grumpis_objects_and_roles_generate_only_actual_new_events(self):
        student_id = self.ids[0]
        base = '/api/admin/students/{}'.format(student_id)
        assigned = self.client.post(base + '/grumpis', json={'n_grumpidex': '001'}, headers=self.teacher)
        self.assertEqual(assigned.status_code, 201)
        self.assertEqual(self.client.post(
            base + '/grumpis', json={'n_grumpidex': '001'}, headers=self.teacher,
        ).status_code, 409)
        self.assertEqual(self.client.post(
            base + '/grumpis/{}/evolve'.format(assigned.json['grumpi']['id']),
            json={'target_n_grumpidex': 'E1'}, headers=self.teacher,
        ).status_code, 200)
        self.assertEqual(self.client.post(
            base + '/objects', json={'item_ids': ['1', '1']}, headers=self.teacher,
        ).status_code, 200)
        role_path = base + '/encargado'
        for tipo in ('erudito', 'erudito', 'jugador', None):
            self.assertEqual(self.client.put(role_path, json={'tipo': tipo}, headers=self.teacher).status_code, 200)
        self.assertEqual(self.client.patch(
            base, json={'rol_encargado': True}, headers=self.teacher,
        ).status_code, 200)
        self.assertEqual(self.client.patch(
            '/api/students/{}'.format(student_id),
            json={'objetos': [{'id': '1', 'cantidad': 3}]}, headers=self.teacher,
        ).status_code, 200)
        notifications = self.notifications()
        types = [notification['tipo'] for notification in notifications['notifications']]
        self.assertEqual(types.count('grumpi'), 2)
        self.assertEqual(types.count('objeto'), 2)
        self.assertEqual(types.count('encargado'), 3)
        self.assertEqual(notifications['unread_count'], 7)
        self.assertEqual(self.client.post(
            '/api/notifications/read-all', headers=self.students[0],
        ).json['marked_count'], 7)
        self.assertEqual(self.notifications()['unread_count'], 0)

        self.assertEqual(self.client.post(
            base + '/objects', json={'item_ids': ['1']}, headers=self.other_teacher,
        ).status_code, 404)
        self.assertEqual(self.notifications(self.students[2])['notifications'], [])

    def test_shop_purchase_notifies_and_disabled_events_are_not_backfilled(self):
        base = '/api/admin/students/{}'.format(self.ids[0])
        self.client.patch(base, json={'grumpidolares': 20}, headers=self.teacher)
        self.assertEqual(self.client.post(
            '/api/shop/purchases', json={'item_id': '1'}, headers=self.students[0],
        ).status_code, 200)
        self.set_preference(False)
        self.client.post(base + '/objects', json={'item_ids': ['2']}, headers=self.teacher)
        self.client.put(base + '/encargado', json={'tipo': 'erudito'}, headers=self.teacher)
        self.set_preference(True)
        self.assertEqual(
            [n['tipo'] for n in self.notifications()['notifications']],
            ['objeto', 'grumpidolares'],
        )

    def test_balance_notifications_cover_adjustments_and_both_student_edit_routes(self):
        base = '/api/admin/students/{}'.format(self.ids[0])
        legacy = '/api/students/{}'.format(self.ids[0])
        self.assertEqual(self.client.put(
            '/api/notifications/push/subscription', json=self.subscription, headers=self.students[0],
        ).status_code, 200)
        with patch('app.services.notification_service.webpush') as send:
            response = self.client.post(base + '/adjustments', json={
                'energias_delta': {'Agua': 2, 'Fuego': 1}, 'grumpidolares_delta': 5,
            }, headers=self.teacher)
            self.assertEqual(response.status_code, 200)
            self.assertCountEqual(
                [n['tipo'] for n in self.notifications()['notifications']],
                ['energia', 'grumpidolares'],
            )
            self.assertEqual(send.call_count, 1)

            for path, data in (
                (base, {'energias': {'Agua': 1, 'Fuego': 2}, 'grumpidolares': 6}),
                (legacy, {'energias': {'Agua': 2}, 'grumpidolares': 7}),
            ):
                self.assertEqual(self.client.patch(path, json=data, headers=self.teacher).status_code, 200)
            self.assertEqual(send.call_count, 3)

            energies = {energy: 3 if energy == 'Agua' else 0 for energy in ENERGY_TYPES}
            payload = {
                'nombre': 'Alumno', 'curso': 3, 'energias': energies,
                'grumpidolares': 8, 'medallas': [], 'rol_encargado': False,
            }
            self.assertEqual(self.client.put(base, json=payload, headers=self.teacher).status_code, 200)
            payload['energias']['Agua'] = 4
            payload['grumpidolares'] = 9
            payload['objetos'] = []
            self.assertEqual(self.client.put(legacy, json=payload, headers=self.teacher).status_code, 200)
            self.assertEqual(send.call_count, 5)
            types = [n['tipo'] for n in self.notifications()['notifications']]
            self.assertEqual(types.count('energia'), 5)
            self.assertEqual(types.count('grumpidolares'), 5)

            self.assertEqual(self.client.post(base + '/adjustments', json={
                'energias_delta': {'Agua': -1, 'Fuego': 0}, 'grumpidolares_delta': -1,
            }, headers=self.teacher).status_code, 200)
            self.assertEqual(self.client.patch(base, json={
                'energias': {'Agua': 3}, 'grumpidolares': 8,
            }, headers=self.teacher).status_code, 200)
            self.assertEqual(self.client.post(base + '/adjustments', json={
                'energias_delta': {'Agua': -100, 'Fuego': 1}, 'grumpidolares_delta': 1,
            }, headers=self.teacher).status_code, 400)
            self.assertEqual(self.client.post(
                base + '/adjustments', json={'grumpidolares_delta': 1}, headers=self.other_teacher,
            ).status_code, 404)
            self.assertEqual(send.call_count, 5)
            self.assertEqual(len(self.notifications()['notifications']), 10)

    def test_balance_notifications_rollback_and_disabled_preference(self):
        base = '/api/admin/students/{}'.format(self.ids[0])
        self.assertEqual(self.client.put(
            '/api/notifications/push/subscription', json=self.subscription, headers=self.students[0],
        ).status_code, 200)
        data = {'energias_delta': {'Agua': 2}, 'grumpidolares_delta': 3}
        with patch('app.services.notification_service.webpush') as send:
            with patch('app.routes.admin_routes.db.session.commit', side_effect=SQLAlchemyError('error')):
                with self.assertLogs(self.app.logger, level='ERROR'):
                    self.assertEqual(self.client.post(
                        base + '/adjustments', json=data, headers=self.teacher,
                    ).status_code, 500)
            self.assertEqual(self.notifications()['notifications'], [])
            with self.app.app_context():
                student = db.session.get(StudentModel, self.ids[0])
                self.assertEqual(student.grumpidolares, 0)
                self.assertEqual(student.energias['Agua'], 0)
            self.set_preference(False)
            self.assertEqual(self.client.post(
                base + '/adjustments', json=data, headers=self.teacher,
            ).status_code, 200)
            self.assertEqual(self.client.patch(base, json={
                'energias': {'Agua': 3}, 'grumpidolares': 4,
            }, headers=self.teacher).status_code, 200)
            self.assertEqual(send.call_count, 0)
            self.set_preference(True)
            self.assertEqual(self.notifications()['notifications'], [])
            self.app.config['VAPID_PRIVATE_KEY'] = None
            with self.assertLogs(self.app.logger, level='WARNING'):
                self.assertEqual(self.client.post(
                    base + '/adjustments', json=data, headers=self.teacher,
                ).status_code, 200)
            self.assertCountEqual(
                [n['tipo'] for n in self.notifications()['notifications']],
                ['energia', 'grumpidolares'],
            )
            self.assertEqual(send.call_count, 0)

    def test_all_requested_events_deliver_push_when_enabled_and_not_when_disabled(self):
        base = '/api/admin/students/{}'.format(self.ids[0])
        self.assertEqual(self.client.put(
            '/api/notifications/push/subscription', json=self.subscription, headers=self.students[0],
        ).status_code, 200)
        with patch('app.services.notification_service.webpush') as send:
            self.assertEqual(self.client.post(base + '/adjustments', json={
                'energias_delta': {'Agua': 1},
            }, headers=self.teacher).status_code, 200)
            self.assertEqual(self.client.post(base + '/adjustments', json={
                'grumpidolares_delta': 1,
            }, headers=self.teacher).status_code, 200)
            grumpi = self.client.post(base + '/grumpis', json={'n_grumpidex': '001'}, headers=self.teacher)
            self.assertEqual(grumpi.status_code, 201)
            self.assertEqual(self.client.post(
                base + '/grumpis/{}/evolve'.format(grumpi.json['grumpi']['id']),
                json={'target_n_grumpidex': 'E1'}, headers=self.teacher,
            ).status_code, 200)
            self.assertEqual(self.create_post().status_code, 201)
            self.assertEqual(self.client.put(
                base + '/encargado', json={'tipo': 'erudito'}, headers=self.teacher,
            ).status_code, 200)
            self.assertEqual(send.call_count, 6)
            self.assertCountEqual(
                [n['tipo'] for n in self.notifications()['notifications']],
                ['energia', 'grumpidolares', 'grumpi', 'grumpi', 'blog', 'encargado'],
            )
            self.set_preference(False)
            self.assertEqual(self.client.post(base + '/adjustments', json={
                'energias_delta': {'Agua': 1}, 'grumpidolares_delta': 1,
            }, headers=self.teacher).status_code, 200)
            self.assertEqual(self.client.post(
                base + '/grumpis', json={'n_grumpidex': '002'}, headers=self.teacher,
            ).status_code, 201)
            self.assertEqual(self.create_post().status_code, 201)
            self.assertEqual(self.client.put(
                base + '/encargado', json={'tipo': 'jugador'}, headers=self.teacher,
            ).status_code, 200)
            self.set_preference(True)
            self.assertEqual(send.call_count, 6)
            self.assertEqual(len(self.notifications()['notifications']), 6)

    def test_pagination_preserves_total_unread_and_rejects_invalid_cursors(self):
        for _ in range(3):
            self.assertEqual(self.create_post().status_code, 201)
        first = self.client.get('/api/notifications?limit=1', headers=self.students[0]).json
        self.assertEqual(first['unread_count'], 3)
        self.assertEqual(len(first['notifications']), 1)
        second = self.client.get(
            '/api/notifications?limit=2&before_id={}'.format(first['next_before_id']),
            headers=self.students[0],
        ).json
        self.assertEqual(second['unread_count'], 3)
        self.assertEqual(len(second['notifications']), 2)
        self.assertIsNone(second['next_before_id'])
        self.assertNotEqual(first['notifications'][0]['id'], second['notifications'][0]['id'])
        for query in ('limit=0', 'limit=101', 'before_id=0', 'before_id=99999999999999999999'):
            self.assertEqual(self.client.get(
                '/api/notifications?' + query, headers=self.students[0],
            ).status_code, 400)

    def test_mark_unread_and_delete_one_are_persistent_and_private(self):
        self.create_post()
        notification_id = self.notifications()['notifications'][0]['id']
        path = '/api/notifications/{}'.format(notification_id)
        for action in ('read', 'unread'):
            self.assertEqual(self.client.post(path + '/' + action).status_code, 401)
            self.assertEqual(self.client.post(path + '/' + action, headers=self.teacher).status_code, 403)
            self.assertEqual(self.client.post(path + '/' + action, headers=self.students[4]).status_code, 404)
        self.assertEqual(self.client.delete(path, headers=self.students[4]).status_code, 404)
        self.assertEqual(self.client.delete(path).status_code, 401)
        self.assertEqual(self.client.delete(path, headers=self.teacher).status_code, 403)
        self.assertTrue(self.client.post(path + '/read', headers=self.students[0]).json['notification']['leida'])
        for _ in range(2):
            response = self.client.post(path + '/unread', headers=self.students[0])
            self.assertEqual(response.status_code, 200)
            self.assertFalse(response.json['notification']['leida'])
        self.assertEqual(self.notifications()['unread_count'], 1)
        with self.app.app_context():
            self.assertIsNone(db.session.get(NotificationModel, notification_id).read_at)
        self.assertEqual(self.client.delete(path, headers=self.students[0]).status_code, 204)
        self.assertEqual(self.client.delete(path, headers=self.students[0]).status_code, 404)
        self.assertEqual(self.client.post(path + '/unread', headers=self.students[0]).status_code, 404)
        self.assertEqual(self.notifications()['unread_count'], 0)
        with self.app.app_context():
            self.assertIsNone(db.session.get(NotificationModel, notification_id))
        self.assertEqual(self.notifications(self.students[4])['unread_count'], 1)

    def test_delete_all_includes_hidden_notifications_and_preserves_others(self):
        self.create_post()
        notification_id = self.notifications()['notifications'][0]['id']
        with self.app.app_context():
            db.session.get(StudentModel, self.ids[0]).curso = 4
            db.session.commit()
        path = '/api/notifications/{}'.format(notification_id)
        self.assertEqual(self.notifications()['notifications'], [])
        self.assertEqual(self.client.post(path + '/unread', headers=self.students[0]).status_code, 404)
        self.assertEqual(self.client.delete(path, headers=self.students[0]).status_code, 404)
        self.assertEqual(self.client.delete('/api/notifications').status_code, 401)
        self.assertEqual(self.client.delete('/api/notifications', headers=self.teacher).status_code, 403)
        self.assertEqual(self.set_preference(False).status_code, 200)
        self.assertEqual(
            self.client.delete('/api/notifications/', headers=self.students[0]).json,
            {'deleted_count': 1},
        )
        self.assertEqual(
            self.client.delete('/api/notifications', headers=self.students[0]).json,
            {'deleted_count': 0},
        )
        with self.app.app_context():
            db.session.get(StudentModel, self.ids[0]).curso = 3
            db.session.commit()
            self.assertIsNone(db.session.get(NotificationModel, notification_id))
        self.assertEqual(self.notifications()['notifications'], [])
        self.assertEqual(self.notifications(self.students[4])['unread_count'], 1)
        self.assertEqual(self.client.get(
            '/api/blog/student/unread', headers=self.students[0],
        ).json['unread_count'], 1)

    def test_notification_changes_roll_back_when_commit_fails(self):
        self.create_post()
        notification_id = self.notifications()['notifications'][0]['id']
        path = '/api/notifications/{}'.format(notification_id)
        for method, route in (
            ('post', path + '/read'),
            ('delete', path),
            ('delete', '/api/notifications'),
        ):
            with patch('app.routes.notification_routes.db.session.commit', side_effect=SQLAlchemyError('error')):
                with self.assertLogs(self.app.logger, level='ERROR'):
                    response = getattr(self.client, method)(route, headers=self.students[0])
            self.assertEqual(response.status_code, 500)
            self.assertEqual(self.notifications()['unread_count'], 1)
            with self.app.app_context():
                self.assertIsNotNone(db.session.get(NotificationModel, notification_id))

        self.client.post(path + '/read', headers=self.students[0])
        with patch('app.routes.notification_routes.db.session.commit', side_effect=SQLAlchemyError('error')):
            with self.assertLogs(self.app.logger, level='ERROR'):
                self.assertEqual(self.client.post(path + '/unread', headers=self.students[0]).status_code, 500)
        self.assertTrue(self.notifications()['notifications'][0]['leida'])
        with patch('sqlalchemy.orm.query.Query.delete', side_effect=SQLAlchemyError('error')):
            with self.assertLogs(self.app.logger, level='ERROR'):
                self.assertEqual(self.client.delete('/api/notifications', headers=self.students[0]).status_code, 500)
        self.assertEqual(len(self.notifications()['notifications']), 1)

    def test_subscription_validation_scope_and_transfer_between_students(self):
        path = '/api/notifications/push/subscription'
        self.assertEqual(self.client.get('/api/notifications/push/public-key', headers=self.students[0]).json,
                         {'public_key': self.public_key})
        for endpoint in (
            'http://fcm.googleapis.com/token',
            'https://127.0.0.1/token',
            'https://fcm.googleapis.com.evil.example/token',
            'https://user@fcm.googleapis.com/token',
            'https://fcm.googleapis.com:444/token',
        ):
            payload = dict(self.subscription, endpoint=endpoint)
            self.assertEqual(self.client.put(path, json=payload, headers=self.students[0]).status_code, 400)
        bad = dict(self.subscription, keys={'p256dh': 'invalid', 'auth': 'invalid'})
        self.assertEqual(self.client.put(path, json=bad, headers=self.students[0]).status_code, 400)
        for headers in (self.students[0], self.students[0], self.students[1]):
            self.assertEqual(self.client.put(path, json=self.subscription, headers=headers).status_code, 200)
        with self.app.app_context():
            self.assertEqual(PushSubscriptionModel.query.count(), 1)
            self.assertEqual(PushSubscriptionModel.query.one().student_id, self.ids[1])
        self.assertEqual(self.client.delete(path, json={'endpoint': self.subscription['endpoint']},
                                            headers=self.students[0]).status_code, 204)
        with self.app.app_context():
            self.assertEqual(PushSubscriptionModel.query.count(), 1)
        self.assertEqual(self.client.delete(path, json={'endpoint': self.subscription['endpoint']},
                                            headers=self.students[1]).status_code, 204)
        with self.app.app_context():
            self.assertEqual(PushSubscriptionModel.query.count(), 0)

    def test_vapid_environment_values_are_loaded_and_cleaned_for_push(self):
        private, public = keys()
        environment = os.environ.copy()
        environment.update({
            'VAPID_PRIVATE_KEY': ' \n' + private[:12] + '\n' + private[12:] + ' ',
            'VAPID_PUBLIC_KEY': '\t' + public[:30] + ' \r\n' + public[30:] + '\n',
            'VAPID_SUBJECT': '  mailto:test@example.test\n',
        })
        subprocess.run(
            [sys.executable, '-c', (
                'import os; from app.config import Config; '
                'assert Config.VAPID_PRIVATE_KEY == os.environ["VAPID_PRIVATE_KEY"]; '
                'assert Config.VAPID_PUBLIC_KEY == os.environ["VAPID_PUBLIC_KEY"]; '
                'assert Config.VAPID_SUBJECT == os.environ["VAPID_SUBJECT"]'
            )],
            env=environment, check=True, capture_output=True,
        )
        self.app.config.update({name: environment[name] for name in (
            'VAPID_PRIVATE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_SUBJECT',
        )})
        response = self.client.get('/api/notifications/push/public-key', headers=self.students[0])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json, {'public_key': public})
        self.assertEqual(response.headers['Cache-Control'], 'no-store')
        self.assertNotIn(private, response.get_data(as_text=True))
        registered = self.client.put(
            '/api/notifications/push/subscription', json=self.subscription, headers=self.students[0],
        )
        self.assertEqual(registered.status_code, 200)
        with self.app.app_context():
            saved = PushSubscriptionModel.query.filter_by(student_id=self.ids[0]).one()
            self.assertEqual(saved.endpoint, self.subscription['endpoint'])
            self.assertEqual(saved.p256dh, self.subscription['keys']['p256dh'])
            self.assertEqual(saved.auth, self.subscription['keys']['auth'])
        with patch('app.services.notification_service.webpush') as send:
            self.assertEqual(self.create_post().status_code, 201)
        self.assertEqual(send.call_args.kwargs['vapid_private_key'], private)
        self.assertEqual(send.call_args.kwargs['vapid_claims']['sub'], 'mailto:test@example.test')

    def test_mismatched_vapid_keys_are_not_exposed_or_registered(self):
        _other_private, other_public = keys()
        self.app.config['VAPID_PUBLIC_KEY'] = other_public
        with self.assertLogs(self.app.logger, level='ERROR') as logs:
            response = self.client.get('/api/notifications/push/public-key', headers=self.students[0])
            registered = self.client.put(
                '/api/notifications/push/subscription', json=self.subscription, headers=self.students[0],
            )
        self.assertEqual(response.status_code, 503)
        self.assertEqual(registered.status_code, 503)
        self.assertEqual(response.json['error']['code'], 'PUSH_NOT_CONFIGURED')
        self.assertNotIn(other_public, response.get_data(as_text=True))
        self.assertNotIn(other_public, ' '.join(logs.output))
        with self.app.app_context():
            self.assertEqual(PushSubscriptionModel.query.count(), 0)

    def test_subscription_lookup_errors_return_json_and_allow_retry(self):
        path = '/api/notifications/push/subscription'
        for method, payload in (
            ('put', self.subscription),
            ('delete', {'endpoint': self.subscription['endpoint']}),
        ):
            with patch('sqlalchemy.orm.query.Query.first', side_effect=SQLAlchemyError('sensitive')):
                with self.assertLogs(self.app.logger, level='ERROR') as logs:
                    response = getattr(self.client, method)(path, json=payload, headers=self.students[0])
            self.assertEqual(response.status_code, 500)
            self.assertEqual(response.json['error']['code'], 'DATABASE_ERROR')
            self.assertNotIn('sensitive', response.get_data(as_text=True))
            self.assertNotIn('sensitive', ' '.join(logs.output))
        self.assertEqual(self.client.put(path, json=self.subscription, headers=self.students[0]).status_code, 200)

    def test_apple_subscription_persists_after_legacy_database_upgrade_and_restart(self):
        private, public = keys()
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'push-test.db'
            config = {
                'TESTING': True,
                'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
                'SQLALCHEMY_DATABASE_URI': 'sqlite:///{}'.format(path.as_posix()),
                'RATELIMIT_STORAGE_URI': 'memory://',
                'VAPID_PRIVATE_KEY': private,
                'VAPID_PUBLIC_KEY': public,
                'VAPID_SUBJECT': 'mailto:test@example.test',
            }
            legacy_app = create_app(config)
            with legacy_app.app_context():
                student = StudentModel(nombre='Alumno legado', curso=3)
                db.session.add(student)
                db.session.commit()
                student_id = student.id
                PushSubscriptionModel.__table__.drop(db.engine)
                self.assertFalse(inspect(db.engine).has_table('student_push_subscriptions'))
                db.session.remove()
                db.engine.dispose()

            upgraded_app = create_app(config)
            with upgraded_app.app_context():
                self.assertTrue(inspect(db.engine).has_table('student_push_subscriptions'))
                headers = self.headers('student', student_id, 'student')
                db.session.remove()
            payload = {
                'endpoint': 'https://web.push.apple.com/QTest/iphone-token',
                'keys': self.subscription['keys'],
            }
            client = upgraded_app.test_client()
            response = client.put(
                '/api/notifications/push/subscription', json=payload, headers=headers,
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json, {'registered': True})
            with upgraded_app.app_context():
                db.session.remove()
                db.engine.dispose()

            restarted_app = create_app(config)
            with restarted_app.app_context():
                subscription = PushSubscriptionModel.query.filter_by(student_id=student_id).one()
                self.assertEqual(subscription.endpoint, payload['endpoint'])
                self.assertEqual(subscription.p256dh, payload['keys']['p256dh'])
                self.assertEqual(subscription.auth, payload['keys']['auth'])
                from app.services.notification_service import deliver_push_notifications, queue_notification
                notification = queue_notification(db.session.get(StudentModel, student_id), 'objeto')
                db.session.commit()
                response = Response()
                response.status_code = 201
                response._content = b''
                with patch('requests.sessions.Session.request', return_value=response) as send:
                    deliver_push_notifications([notification])
                self.assertEqual(send.call_count, 1)
                self.assertEqual(send.call_args.args[1], payload['endpoint'])
                db.session.remove()
                db.engine.dispose()

    def test_subscription_save_rolls_back_and_can_be_retried(self):
        path = '/api/notifications/push/subscription'
        with patch('app.routes.notification_routes.db.session.commit', side_effect=SQLAlchemyError('error')):
            with self.assertLogs(self.app.logger, level='ERROR'):
                failed = self.client.put(path, json=self.subscription, headers=self.students[0])
        self.assertEqual(failed.status_code, 500)
        self.assertEqual(failed.json['error']['code'], 'DATABASE_ERROR')
        with self.app.app_context():
            self.assertEqual(PushSubscriptionModel.query.count(), 0)
        retried = self.client.put(path, json=self.subscription, headers=self.students[0])
        self.assertEqual(retried.status_code, 200)
        self.assertEqual(retried.json, {'registered': True})

    def test_push_is_sent_only_after_commit_with_generic_payload(self):
        self.client.put('/api/notifications/push/subscription', json=self.subscription, headers=self.students[0])
        base = '/api/admin/students/{}'.format(self.ids[0])
        with patch('app.services.notification_service.webpush') as send:
            response = self.client.post(base + '/grumpis', json={'n_grumpidex': '001'}, headers=self.teacher)
            self.assertEqual(response.status_code, 201)
            self.assertEqual(send.call_count, 1)
            payload = json.loads(send.call_args.kwargs['data'])
            self.assertEqual(payload, {
                'title': 'Tienes nuevos avisos',
                'body': 'Abre la aplicación para consultar tus notificaciones.',
                'url': '/menu',
            })
            self.assertFalse(send.call_args.kwargs['requests_session'].trust_env)
            self.set_preference(False)
            self.client.post(base + '/objects', json={'item_ids': ['1']}, headers=self.teacher)
            self.client.post(base + '/grumpis', json={'n_grumpidex': '002'}, headers=self.teacher)
            self.client.put(base + '/encargado', json={'tipo': 'erudito'}, headers=self.teacher)
            self.create_post()
            self.assertEqual(send.call_count, 1)
            self.set_preference(True)
            with patch('app.routes.admin_routes.db.session.commit', side_effect=SQLAlchemyError('error')):
                with self.assertLogs(self.app.logger, level='ERROR'):
                    self.assertEqual(self.client.post(
                        base + '/objects', json={'item_ids': ['2']}, headers=self.teacher,
                    ).status_code, 500)
            self.assertEqual(send.call_count, 1)
        self.assertEqual([n['tipo'] for n in self.notifications()['notifications']], ['grumpi'])

    def test_push_payload_does_not_vary_by_event(self):
        self.client.put('/api/notifications/push/subscription', json=self.subscription, headers=self.students[0])
        with patch('app.services.notification_service.webpush') as send:
            self.assertEqual(self.create_post().status_code, 201)
            self.assertEqual(self.client.post(
                '/api/admin/students/{}/grumpis'.format(self.ids[0]),
                json={'n_grumpidex': '001'}, headers=self.teacher,
            ).status_code, 201)
        self.assertEqual(send.call_count, 2)
        self.assertEqual(
            json.loads(send.call_args_list[0].kwargs['data']),
            json.loads(send.call_args_list[1].kwargs['data']),
        )

    def test_expired_push_removed_and_unconfigured_push_returns_error(self):
        path = '/api/notifications/push/subscription'
        self.client.put(path, json=self.subscription, headers=self.students[0])
        response = Response()
        response.status_code = 410
        with patch('app.services.notification_service.webpush',
                   side_effect=WebPushException('expired', response=response)):
            self.assertEqual(self.create_post().status_code, 201)
        with self.app.app_context():
            self.assertEqual(PushSubscriptionModel.query.count(), 0)
            self.assertEqual(NotificationModel.query.filter_by(student_id=self.ids[0]).count(), 1)
        self.app.config['VAPID_PRIVATE_KEY'] = None
        self.assertEqual(self.client.get('/api/notifications/push/public-key', headers=self.students[0]).status_code, 503)
        self.assertEqual(self.client.put(path, json=self.subscription, headers=self.students[0]).status_code, 503)
        private, public = keys()
        self.app.config.update(VAPID_PRIVATE_KEY=private, VAPID_PUBLIC_KEY=public, VAPID_SUBJECT='mailto:')
        with self.assertLogs(self.app.logger, level='ERROR'):
            self.assertEqual(self.client.get(
                '/api/notifications/push/public-key', headers=self.students[0],
            ).status_code, 503)

    def test_real_webpush_encrypts_payload_and_does_not_follow_redirects(self):
        self.client.put(
            '/api/notifications/push/subscription',
            json=self.subscription, headers=self.students[0],
        )
        response = Response()
        response.status_code = 201
        response._content = b''
        with patch('requests.sessions.Session.request', return_value=response) as request:
            self.assertEqual(self.create_post().status_code, 201)
        self.assertEqual(request.call_count, 1)
        self.assertFalse(request.call_args.kwargs['allow_redirects'])
        self.assertEqual(request.call_args.kwargs['timeout'], 3)
        self.assertNotIn(b'Tienes nuevos avisos', request.call_args.kwargs['data'])
        self.assertIn('Authorization', request.call_args.kwargs['headers'])

    def test_delivery_failure_is_logged_without_leaking_subscription(self):
        self.client.put(
            '/api/notifications/push/subscription',
            json=self.subscription, headers=self.students[0],
        )
        response = Response()
        response.status_code = 503
        with patch('app.services.notification_service.webpush',
                   side_effect=WebPushException('sensitive-token', response=response)):
            with self.assertLogs(self.app.logger, level='WARNING') as logs:
                self.assertEqual(self.create_post().status_code, 201)
        self.assertNotIn('sensitive-token', ' '.join(logs.output))
        self.assertEqual(self.notifications()['unread_count'], 1)

    def test_deleting_student_removes_only_their_notifications_and_subscriptions(self):
        self.client.put(
            '/api/notifications/push/subscription',
            json=self.subscription, headers=self.students[0],
        )
        with patch('app.services.notification_service.webpush'):
            self.create_post()
        self.assertEqual(self.client.delete(
            '/api/admin/students/{}'.format(self.ids[0]), headers=self.teacher,
        ).status_code, 204)
        with self.app.app_context():
            self.assertEqual(NotificationModel.query.filter_by(student_id=self.ids[0]).count(), 0)
            self.assertEqual(PushSubscriptionModel.query.filter_by(student_id=self.ids[0]).count(), 0)
        self.assertEqual(self.notifications(self.students[4])['unread_count'], 1)


if __name__ == '__main__':
    unittest.main()
