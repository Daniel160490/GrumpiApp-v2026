import unittest

from app import create_app, db
from app.models.admin_user import AdminUserModel
from app.models.center import CenterModel
from app.services.auth_service import verify_password


SETUP_CODE = 'test-only-first-setup-code'
ADMIN_EMAIL = 'setup-admin@example.test'
ADMIN_PASSWORD = 'ASetupPasswordThatIsLongEnough123!'


class FirstAdminSetupRoutesTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app({
            'TESTING': True,
            'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
            'SQLALCHEMY_DATABASE_URI': 'sqlite://',
            'RATELIMIT_STORAGE_URI': 'memory://',
            'ADMIN_SETUP_CODE': SETUP_CODE,
        })
        self.client = self.app.test_client()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def setup_headers(self, code=SETUP_CODE):
        return {'X-Admin-Setup-Token': code}

    def setup_payload(self):
        return {
            'nombre': 'Admin inicial',
            'email': ADMIN_EMAIL,
            'password': ADMIN_PASSWORD,
            'rol': 'admin',
            'center_id': 1,
        }

    def test_setup_status_and_first_admin_creation_issue_login_session(self):
        status = self.client.get('/api/auth/setup-status')
        self.assertEqual(status.status_code, 200)
        self.assertEqual(status.get_json(), {'has_admin': False})

        created = self.client.post(
            '/api/auth/setup-admin',
            json=self.setup_payload(),
            headers=self.setup_headers(),
        )
        self.assertEqual(created.status_code, 201)
        response_data = created.get_json()
        self.assertEqual(response_data['token_type'], 'Bearer')
        self.assertEqual(response_data['expires_in'], 3600)
        self.assertEqual(response_data['user']['email'], ADMIN_EMAIL)
        self.assertEqual(response_data['user']['rol'], 'profesor')
        self.assertNotIn('password', response_data['user'])
        self.assertNotIn('password_hash', response_data['user'])

        with self.app.app_context():
            self.assertEqual(AdminUserModel.query.count(), 1)
            admin = AdminUserModel.query.filter_by(email=ADMIN_EMAIL).one()
            self.assertNotEqual(admin.password_hash, ADMIN_PASSWORD)
            self.assertTrue(verify_password(admin.password_hash, ADMIN_PASSWORD))

        status = self.client.get('/api/auth/setup-status')
        self.assertEqual(status.get_json(), {'has_admin': True})
        token = response_data['access_token']
        admin_list = self.client.get(
            '/api/admin/students',
            headers={'Authorization': 'Bearer ' + token},
        )
        self.assertEqual(admin_list.status_code, 200)

        duplicate_payload = self.setup_payload()
        duplicate_payload['email'] = 'second-admin@example.test'
        already_exists = self.client.post(
            '/api/auth/setup-admin',
            json=duplicate_payload,
            headers=self.setup_headers(),
        )
        self.assertEqual(already_exists.status_code, 201)
        self.assertEqual(
            already_exists.get_json()['user']['email'],
            'second-admin@example.test',
        )
        self.assertEqual(
            already_exists.get_json()['user']['rol'],
            'profesor',
        )

        duplicate_email = self.client.post(
            '/api/auth/setup-admin',
            json=self.setup_payload(),
            headers=self.setup_headers(),
        )
        self.assertEqual(duplicate_email.status_code, 409)

    def test_setup_requires_configured_token_and_valid_payload(self):
        public_status = self.client.get('/api/auth/setup-status')
        self.assertEqual(public_status.get_json(), {'has_admin': False})
        self.assertNotIn(SETUP_CODE, public_status.get_data(as_text=True))

        unauthorized = self.client.post(
            '/api/auth/setup-admin',
            json=self.setup_payload(),
        )
        self.assertEqual(unauthorized.status_code, 403)
        self.assertEqual(
            unauthorized.get_json()['error']['code'],
            'SETUP_TOKEN_INVALID',
        )

        invalid_payload = self.setup_payload()
        invalid_payload['rol'] = 'student'
        invalid = self.client.post(
            '/api/auth/setup-admin',
            json=invalid_payload,
            headers=self.setup_headers(),
        )
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(
            self.client.get('/api/auth/setup-status').get_json(),
            {'has_admin': False},
        )

        disabled_app = create_app({
            'TESTING': True,
            'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
            'SQLALCHEMY_DATABASE_URI': 'sqlite://',
            'RATELIMIT_STORAGE_URI': 'memory://',
            'ADMIN_SETUP_CODE': None,
        })
        try:
            disabled = disabled_app.test_client().post(
                '/api/auth/setup-admin',
                json=self.setup_payload(),
            )
            self.assertEqual(disabled.status_code, 503)
            self.assertEqual(
                disabled.get_json()['error']['code'],
                'SETUP_DISABLED',
            )
        finally:
            with disabled_app.app_context():
                db.session.remove()
                db.drop_all()

    def test_setup_accepts_six_character_password_and_rejects_five(self):
        payload = self.setup_payload()
        payload['password'] = 'abc12'
        rejected = self.client.post(
            '/api/auth/setup-admin',
            json=payload,
            headers=self.setup_headers(),
        )
        self.assertEqual(rejected.status_code, 400)

        payload['password'] = 'abc123'
        accepted = self.client.post(
            '/api/auth/setup-admin',
            json=payload,
            headers=self.setup_headers(),
        )
        self.assertEqual(accepted.status_code, 201)
        with self.app.app_context():
            admin = AdminUserModel.query.filter_by(email=ADMIN_EMAIL).one()
            self.assertTrue(verify_password(admin.password_hash, 'abc123'))

    def test_setup_links_a_public_center_when_provided(self):
        with self.app.app_context():
            center = CenterModel.query.filter_by(official_code='28000029').one()
            center_id = center.id

        payload = self.setup_payload()
        payload['center_id'] = center_id
        created = self.client.post(
            '/api/auth/setup-admin',
            json=payload,
            headers=self.setup_headers(),
        )
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.get_json()['user']['center_id'], center_id)

        with self.app.app_context():
            admin = AdminUserModel.query.filter_by(email=ADMIN_EMAIL).one()
            self.assertEqual(admin.center_id, center_id)

    def test_setup_rejects_unknown_center(self):
        payload = self.setup_payload()
        payload['center_id'] = 999999
        response = self.client.post(
            '/api/auth/setup-admin',
            json=payload,
            headers=self.setup_headers(),
        )
        self.assertEqual(response.status_code, 400)

    def test_setup_requires_center(self):
        payload = self.setup_payload()
        payload.pop('center_id')
        response = self.client.post(
            '/api/auth/setup-admin',
            json=payload,
            headers=self.setup_headers(),
        )
        self.assertEqual(response.status_code, 400)

    def test_second_professor_in_same_center_starts_without_students(self):
        first = self.client.post(
            '/api/auth/setup-admin',
            json=self.setup_payload(),
            headers=self.setup_headers(),
        )
        self.assertEqual(first.status_code, 201)
        first_token = first.get_json()['access_token']

        second_payload = self.setup_payload()
        second_payload['email'] = 'second-professor@example.test'
        second = self.client.post(
            '/api/auth/setup-admin',
            json=second_payload,
            headers=self.setup_headers(),
        )
        self.assertEqual(second.status_code, 201)
        second_token = second.get_json()['access_token']

        created = self.client.post('/api/admin/students', json={
            'nombre': 'Alumno del primero',
            'curso': 3,
        }, headers={'Authorization': 'Bearer ' + first_token})
        self.assertEqual(created.status_code, 201)

        second_list = self.client.get(
            '/api/admin/students',
            headers={'Authorization': 'Bearer ' + second_token},
        )
        self.assertEqual(second_list.status_code, 200)
        self.assertEqual(second_list.get_json()['students'], [])


if __name__ == '__main__':
    unittest.main()
