import unittest

from app import create_app, db
from app.models.admin_user import AdminUserModel
from app.services.auth_service import verify_password


ADMIN_EMAIL = 'first.admin@example.test'
ADMIN_PASSWORD = 'AStrongFirstAdminPassword123!'


class FirstAdminCommandTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app({
            'TESTING': True,
            'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
            'SQLALCHEMY_DATABASE_URI': 'sqlite://',
            'RATELIMIT_STORAGE_URI': 'memory://',
        })

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def test_command_creates_professors_even_when_one_exists(self):
        runner = self.app.test_cli_runner()
        created = runner.invoke(
            args=['create-first-admin'],
            input='First Admin\n{}\n{}\n{}\nadmin\n1\n'.format(
                ADMIN_EMAIL,
                ADMIN_PASSWORD,
                ADMIN_PASSWORD,
            ),
        )
        self.assertEqual(created.exit_code, 0, created.output)
        self.assertIn('ADMIN_CREATED', created.output)

        with self.app.app_context():
            self.assertEqual(AdminUserModel.query.count(), 1)
            admin = AdminUserModel.query.filter_by(email=ADMIN_EMAIL).one()
            self.assertTrue(verify_password(admin.password_hash, ADMIN_PASSWORD))
            self.assertNotEqual(admin.password_hash, ADMIN_PASSWORD)

        second = runner.invoke(
            args=['create-first-admin'],
            input='Second Admin\nsecond@example.test\n{}\n{}\nprofesor\n1\n'.format(
                ADMIN_PASSWORD,
                ADMIN_PASSWORD,
            ),
        )
        self.assertEqual(second.exit_code, 0, second.output)
        self.assertIn('ADMIN_CREATED', second.output)
        with self.app.app_context():
            self.assertEqual(AdminUserModel.query.count(), 2)

        response = self.app.test_client().post('/api/auth/login', json={
            'email': ADMIN_EMAIL,
            'password': ADMIN_PASSWORD,
        })
        self.assertEqual(response.status_code, 200)

    def test_existing_professor_does_not_block_new_professor_setup(self):
        with self.app.app_context():
            db.session.add(AdminUserModel(
                nombre='Profesor existente',
                email='profesor@example.test',
                password_hash='unused-hash',
                rol='profesor',
                activo=True,
            ))
            db.session.commit()

        result = self.app.test_cli_runner().invoke(
            args=['create-first-admin'],
            input='Second Admin\nsecond@example.test\n{}\n{}\nprofesor\n1\n'.format(
                ADMIN_PASSWORD,
                ADMIN_PASSWORD,
            ),
        )
        self.assertEqual(result.exit_code, 0, result.output)
        self.assertIn('ADMIN_CREATED', result.output)
        with self.app.app_context():
            self.assertEqual(AdminUserModel.query.count(), 2)


if __name__ == '__main__':
    unittest.main()
