import unittest

from app import create_app, db
from app.models.center import CenterModel
from app.models.student import StudentModel
from app.services.auth_service import create_professor


SECRET_KEY = 'test-only-secret-key-for-unit-tests-32chars'


class TeacherScopeAndObjectsTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app({
            'TESTING': True,
            'SECRET_KEY': SECRET_KEY,
            'SQLALCHEMY_DATABASE_URI': 'sqlite://',
            'RATELIMIT_STORAGE_URI': 'memory://',
        })
        self.client = self.app.test_client()
        with self.app.app_context():
            centers = CenterModel.query.order_by(CenterModel.id).limit(2).all()
            self.center_one_id = centers[0].id
            self.center_two_id = centers[1].id
            self.teacher_one = create_professor(
                'Profesor Uno',
                'profesor1@example.test',
                'StrongPassword123!',
                'profesor',
                self.center_one_id,
            )
            self.teacher_two = create_professor(
                'Profesor Dos',
                'profesor2@example.test',
                'StrongPassword123!',
                'profesor',
                self.center_one_id,
            )
            self.teacher_one_id = self.teacher_one.id
            self.teacher_two_id = self.teacher_two.id

        self.teacher_one_headers = self.login(
            'profesor1@example.test',
            'StrongPassword123!',
        )
        self.teacher_two_headers = self.login(
            'profesor2@example.test',
            'StrongPassword123!',
        )

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def login(self, email, password):
        response = self.client.post('/api/auth/login', json={
            'email': email,
            'password': password,
        })
        self.assertEqual(response.status_code, 200)
        return {
            'Authorization': 'Bearer ' + response.get_json()['access_token']
        }

    def create_student(self, headers, name, center_id):
        response = self.client.post('/api/admin/students', json={
            'nombre': name,
            'curso': 3,
            'center_id': center_id,
        }, headers=headers)
        self.assertEqual(response.status_code, 201)
        return response.get_json()['student']

    def test_professor_only_manages_own_students_and_center(self):
        first = self.create_student(
            self.teacher_one_headers,
            'Alumno Uno',
            self.center_one_id,
        )
        second = self.create_student(
            self.teacher_two_headers,
            'Alumno Dos',
            self.center_one_id,
        )

        first_list = self.client.get(
            '/api/admin/students',
            headers=self.teacher_one_headers,
        )
        self.assertEqual(
            [student['id'] for student in first_list.get_json()['students']],
            [first['id']],
        )
        compatible_list = self.client.get(
            '/api/students',
            headers=self.teacher_one_headers,
        )
        self.assertEqual(
            [student['id'] for student in compatible_list.get_json()],
            [first['id']],
        )
        self.assertEqual(first['teacher_id'], self.teacher_one_id)
        self.assertEqual(first['center_id'], self.center_one_id)
        self.assertEqual(second['teacher_id'], self.teacher_two_id)
        self.assertEqual(second['center_id'], self.center_one_id)

        cross_get = self.client.get(
            '/api/admin/students/{}'.format(second['id']),
            headers=self.teacher_one_headers,
        )
        self.assertEqual(cross_get.status_code, 404)

        cross_update = self.client.patch(
            '/api/admin/students/{}'.format(second['id']),
            json={'curso': 4},
            headers=self.teacher_one_headers,
        )
        self.assertEqual(cross_update.status_code, 404)

        cross_pin = self.client.put(
            '/api/admin/students/{}/pin'.format(second['id']),
            json={'pin': '1234'},
            headers=self.teacher_one_headers,
        )
        self.assertEqual(cross_pin.status_code, 404)

        cross_object_assignment = self.client.post(
            '/api/admin/students/{}/objects'.format(second['id']),
            json={'item_ids': ['1']},
            headers=self.teacher_one_headers,
        )
        self.assertEqual(cross_object_assignment.status_code, 404)

        cross_grumpi_assignment = self.client.post(
            '/api/admin/students/{}/grumpis'.format(second['id']),
            json={'n_grumpidex': '001'},
            headers=self.teacher_one_headers,
        )
        self.assertEqual(cross_grumpi_assignment.status_code, 404)

        cross_adjustment = self.client.post(
            '/api/admin/students/{}/adjustments'.format(second['id']),
            json={'grumpidolares_delta': 1},
            headers=self.teacher_one_headers,
        )
        self.assertEqual(cross_adjustment.status_code, 404)

    def test_student_has_unique_link_credentials_and_code_is_required(self):
        student = self.create_student(
            self.teacher_one_headers,
            'Alumno enlace',
            self.center_one_id,
        )
        self.assertTrue(student['access_code'])
        self.assertTrue(student['access_token'])
        second = self.create_student(
            self.teacher_one_headers,
            'Alumno enlace dos',
            self.center_one_id,
        )
        self.assertNotEqual(student['access_code'], second['access_code'])
        self.assertNotEqual(student['access_token'], second['access_token'])

        set_pin = self.client.put(
            '/api/admin/students/{}/pin'.format(student['id']),
            json={'pin': '0421'},
            headers=self.teacher_one_headers,
        )
        self.assertEqual(set_pin.status_code, 200)
        self.assertEqual(set_pin.get_json()['student']['pin'], '0421')

        rejected = self.client.post('/api/auth/students/link-login', json={
            'student_id': student['id'],
            'access_token': student['access_token'],
            'access_code': 'incorrecto',
        })
        self.assertEqual(rejected.status_code, 401)

        pin_rejected = self.client.post('/api/auth/students/link-login', json={
            'student_id': student['id'],
            'access_token': student['access_token'],
            'pin': '0000',
        })
        self.assertEqual(pin_rejected.status_code, 401)

        accepted = self.client.post('/api/auth/students/link-login', json={
            'student_id': student['id'],
            'access_token': student['access_token'],
            'pin': '0421',
        })
        self.assertEqual(accepted.status_code, 200)

        accepted = self.client.post('/api/auth/students/link-login', json={
            'student_id': student['id'],
            'access_token': student['access_token'],
            'access_code': student['access_code'],
        })
        self.assertEqual(accepted.status_code, 200)
        self.assertEqual(
            accepted.get_json()['student']['id'],
            student['id'],
        )

        with self.app.app_context():
            persisted = db.session.get(StudentModel, student['id'])
            self.assertEqual(persisted.access_code, student['access_code'])
            self.assertEqual(persisted.access_token, student['access_token'])

    def test_objects_catalog_and_assignment_are_persistent(self):
        catalog = self.client.get('/api/objects')
        self.assertEqual(catalog.status_code, 200)
        self.assertEqual(len(catalog.get_json()['objects']), 6)

        student = self.create_student(
            self.teacher_one_headers,
            'Alumno objetos',
            self.center_one_id,
        )
        assigned = self.client.post(
            '/api/admin/students/{}/objects'.format(student['id']),
            json={'item_ids': ['1', '2', '1']},
            headers=self.teacher_one_headers,
        )
        self.assertEqual(assigned.status_code, 200)
        self.assertEqual(assigned.get_json()['student']['objetos'], [
            {'id': '1', 'nombre': 'Poción', 'cantidad': 2},
            {'id': '2', 'nombre': 'Antídoto', 'cantidad': 1},
        ])

        with self.app.app_context():
            persisted = db.session.get(StudentModel, student['id'])
            self.assertEqual(persisted.objetos, [
                {'id': '1', 'nombre': 'Poción', 'cantidad': 2},
                {'id': '2', 'nombre': 'Antídoto', 'cantidad': 1},
            ])


if __name__ == '__main__':
    unittest.main()