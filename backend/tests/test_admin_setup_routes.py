import unittest

from app import create_app, db
from app.models.admin_user import AdminUserModel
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

        already_exists = self.client.post(
            '/api/auth/setup-admin',
            json=self.setup_payload(),
            headers=self.setup_headers(),
        )
        self.assertEqual(already_exists.status_code, 409)
        self.assertEqual(
            already_exists.get_json()['error']['code'],
            'ADMIN_ALREADY_EXISTS',
        )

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


if __name__ == '__main__':
    unittest.main()
