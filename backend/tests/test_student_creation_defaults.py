import unittest

from app import create_app, db
from app.models.center import CenterModel
from app.models.student import ENERGY_TYPES, StudentModel


ADMIN_EMAIL = 'admin@example.test'
ADMIN_PASSWORD = 'StrongAdminPass123!'
SECRET_KEY = 'test-only-secret-key-for-unit-tests-32chars'


class StudentCreationDefaultsTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app({
            'TESTING': True,
            'SECRET_KEY': SECRET_KEY,
            'SQLALCHEMY_DATABASE_URI': 'sqlite://',
            'RATELIMIT_STORAGE_URI': 'memory://',
            'BOOTSTRAP_ADMIN_EMAIL': ADMIN_EMAIL,
            'BOOTSTRAP_ADMIN_PASSWORD': ADMIN_PASSWORD,
        })
        self.client = self.app.test_client()
        response = self.client.post('/api/auth/login', json={
            'email': ADMIN_EMAIL,
            'password': ADMIN_PASSWORD,
        })
        self.assertEqual(response.status_code, 200)
        self.headers = {
            'Authorization': 'Bearer ' + response.get_json()['access_token']
        }

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def test_create_app_does_not_seed_students(self):
        with self.app.app_context():
            self.assertEqual(StudentModel.query.count(), 0)

    def test_both_student_create_routes_return_empty_initial_state(self):
        endpoints = (
            '/api/admin/students',
            '/api/students/',
        )
        for index, endpoint in enumerate(endpoints):
            with self.subTest(endpoint=endpoint):
                response = self.client.post(endpoint, json={
                    'nombre': 'Alumno {}'.format(index),
                    'curso': index + 1,
                    'center_id': 1,
                }, headers=self.headers)
                self.assertEqual(response.status_code, 201)
                student = response.get_json()['student']
                self.assertEqual(student['grumpidolares'], 0)
                self.assertEqual(
                    student['energias'],
                    {energy_type: 0 for energy_type in ENERGY_TYPES},
                )
                self.assertEqual(student['medallas'], [])
                self.assertEqual(student['objetos'], [])
                self.assertFalse(student['rol_encargado'])
                collection = self.client.get(
                    '/api/admin/students/{}/grumpis'.format(student['id']),
                    headers=self.headers,
                )
                self.assertEqual(collection.status_code, 200)
                self.assertEqual(collection.get_json(), {'grumpis': []})

    def test_create_routes_reject_nonempty_initial_state(self):
        endpoints = ('/api/admin/students', '/api/students/')
        nonempty_fields = (
            {'grumpidolares': 1},
            {'energias': {'Agua': 1}},
            {'medallas': [1]},
            {'objetos': ['sombrero']},
            {'rol_encargado': True},
        )
        for endpoint in endpoints:
            for index, field in enumerate(nonempty_fields):
                with self.subTest(endpoint=endpoint, field=field):
                    response = self.client.post(endpoint, json={
                        'nombre': 'No inicial {}'.format(index),
                        'curso': 2,
                        'center_id': 1,
                        **field,
                    }, headers=self.headers)
                    self.assertEqual(response.status_code, 400)
        with self.app.app_context():
            self.assertEqual(StudentModel.query.count(), 0)

    def test_student_patch_merges_partial_energy_and_replaces_objects(self):
        created = self.client.post('/api/students/', json={
            'nombre': 'Alumno editable',
            'curso': 4,
            'center_id': 1,
        }, headers=self.headers)
        student_id = created.get_json()['student']['id']
        endpoint = '/api/students/{}'.format(student_id)

        first_update = self.client.patch(endpoint, json={
            'energias': {'Agua': 2},
            'objetos': [{'id': 'libro', 'cantidad': 1}],
        }, headers=self.headers)
        self.assertEqual(first_update.status_code, 200)
        self.assertEqual(first_update.get_json()['student']['energias']['Agua'], 2)

        second_update = self.client.patch(endpoint, json={
            'energias': {'Fuego': 3},
        }, headers=self.headers)
        self.assertEqual(second_update.status_code, 200)
        student = second_update.get_json()['student']
        self.assertEqual(student['energias']['Agua'], 2)
        self.assertEqual(student['energias']['Fuego'], 3)
        self.assertEqual(student['objetos'], [{'id': 'libro', 'cantidad': 1}])

        remove_objects = self.client.patch(endpoint, json={
            'objetos': [],
        }, headers=self.headers)
        self.assertEqual(remove_objects.status_code, 200)
        self.assertEqual(remove_objects.get_json()['student']['objetos'], [])

    def test_student_creation_can_link_a_public_center(self):
        with self.app.app_context():
            center_id = CenterModel.query.filter_by(
                official_code='28000029'
            ).one().id

        response = self.client.post('/api/admin/students', json={
            'nombre': 'Alumno con centro',
            'curso': 3,
            'center_id': center_id,
        }, headers=self.headers)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            response.get_json()['student']['center_id'],
            center_id,
        )


if __name__ == '__main__':
    unittest.main()
