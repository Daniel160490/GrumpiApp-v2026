import unittest

from app import create_app, db
from app.models.center import CenterModel
from app.models.student import ENERGY_TYPES, StudentModel
from app.services.auth_service import create_access_token, create_professor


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

        assigned = self.client.post(
            '/api/admin/students/{}/grumpis'.format(second['id']),
            json={'n_grumpidex': '001'},
            headers=self.teacher_two_headers,
        )
        self.assertEqual(assigned.status_code, 201)
        cross_evolution = self.client.post(
            '/api/admin/students/{}/grumpis/{}/evolve'.format(
                second['id'], assigned.json['grumpi']['id'],
            ),
            json={'target_n_grumpidex': 'E1'},
            headers=self.teacher_one_headers,
        )
        self.assertEqual(cross_evolution.status_code, 404)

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

    def test_teacher_student_routes_return_consistent_access_data_without_exposing_it_to_students(self):
        created = self.create_student(self.teacher_one_headers, 'Alumno acceso', self.center_one_id)
        student_id = created['id']
        admin_path = '/api/admin/students/{}'.format(student_id)
        compatible_path = '/api/students/{}'.format(student_id)
        fields = ('access_code', 'access_token', 'pin', 'pin_configured', 'teacher_id', 'center_id')

        def assert_access_data(student, expected):
            self.assertEqual({field: student[field] for field in fields}, expected)

        expected = {field: created[field] for field in fields}
        self.assertTrue(expected['access_code'])
        self.assertTrue(expected['access_token'])
        self.assertIsNone(expected['pin'])
        self.assertFalse(expected['pin_configured'])
        for path, key in (
            ('/api/admin/students', 'students'),
            ('/api/students', None),
        ):
            response = self.client.get(path, headers=self.teacher_one_headers)
            self.assertEqual(response.status_code, 200)
            students = response.json[key] if key else response.json
            assert_access_data(students[0], expected)
        self.assertEqual(self.client.get(
            '/api/students', headers=self.teacher_two_headers,
        ).json, [])
        self.assertEqual(self.client.get(
            compatible_path, headers=self.teacher_two_headers,
        ).status_code, 404)

        response = self.client.put(
            admin_path + '/pin', json={'pin': '0421'}, headers=self.teacher_one_headers,
        )
        self.assertEqual(response.status_code, 200)
        expected.update(pin='0421', pin_configured=True)
        assert_access_data(response.json['student'], expected)
        for path, key in ((admin_path, 'student'), (compatible_path, None)):
            response = self.client.get(path, headers=self.teacher_one_headers)
            self.assertEqual(response.status_code, 200)
            assert_access_data(response.json[key] if key else response.json, expected)
        assert_access_data(self.client.get(
            '/api/admin/students', headers=self.teacher_one_headers,
        ).json['students'][0], expected)
        assert_access_data(self.client.get(
            '/api/students', headers=self.teacher_one_headers,
        ).json[0], expected)

        for path in (admin_path, compatible_path):
            response = self.client.patch(path, json={'nombre': 'Alumno actualizado'}, headers=self.teacher_one_headers)
            self.assertEqual(response.status_code, 200)
            assert_access_data(response.json['student'], expected)
        payload = {
            'nombre': 'Alumno actualizado', 'curso': 3, 'grumpidolares': 0,
            'energias': {energy: 0 for energy in ENERGY_TYPES},
            'medallas': [], 'objetos': [], 'rol_encargado': False,
        }
        for path in (admin_path, compatible_path):
            response = self.client.put(path, json=payload, headers=self.teacher_one_headers)
            self.assertEqual(response.status_code, 200)
            assert_access_data(response.json['student'], expected)

        with self.app.app_context():
            student_headers = {
                'Authorization': 'Bearer ' + create_access_token('student', student_id, 'student')
            }
        self.assertEqual(self.client.get('/api/students', headers=student_headers).status_code, 403)
        self.assertEqual(self.client.get(admin_path, headers=student_headers).status_code, 403)
        self.assertEqual(self.client.patch(
            compatible_path, json={'nombre': 'Otro'}, headers=student_headers,
        ).status_code, 403)
        profile = self.client.get(compatible_path, headers=student_headers)
        self.assertEqual(profile.status_code, 200)
        self.assertTrue(set(fields[:-1]).isdisjoint(profile.json))
        login = self.client.post('/api/auth/students/quick-login', json={'student_id': student_id, 'pin': '0421'})
        self.assertEqual(login.status_code, 200)
        self.assertTrue(set(fields[:-1]).isdisjoint(login.json['student']))
        roster = self.client.get('/api/auth/students').json['students']
        self.assertTrue(all(set(fields[:-1]).isdisjoint(student) for student in roster))

        with self.app.app_context():
            db.session.get(StudentModel, student_id).credential.pin_encrypted = None
            db.session.commit()
        expected['pin'] = None
        assert_access_data(self.client.get(
            compatible_path, headers=self.teacher_one_headers,
        ).json, expected)
        assert_access_data(self.client.get(
            admin_path, headers=self.teacher_one_headers,
        ).json['student'], expected)

        legacy_created = self.client.post('/api/students', json={
            'nombre': 'Alta compatible', 'curso': 3,
        }, headers=self.teacher_one_headers)
        self.assertEqual(legacy_created.status_code, 201)
        self.assertTrue(legacy_created.json['student']['access_code'])
        self.assertTrue(legacy_created.json['student']['access_token'])
        self.assertIsNone(legacy_created.json['student']['pin'])
        self.assertFalse(legacy_created.json['student']['pin_configured'])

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

    def test_teacher_assigns_types_and_student_profile_exposes_encargado(self):
        student = self.create_student(self.teacher_one_headers, 'Alumno', self.center_one_id)
        student_id = student['id']
        with self.app.app_context():
            student_headers = {
                'Authorization': 'Bearer ' + create_access_token('student', student_id, 'student')
            }
        catalog = self.client.get('/api/admin/encargados', headers=self.teacher_one_headers)
        self.assertEqual(catalog.status_code, 200)
        roles = catalog.json['encargados']
        self.assertEqual(len(roles), 10)
        self.assertEqual(len({role['tipo'] for role in roles}), 10)
        self.assertTrue(all(role['nombre'] and role['descripcion'] and role['imagen'] for role in roles))
        self.assertEqual(self.client.get('/api/admin/encargados').status_code, 401)
        self.assertEqual(self.client.get('/api/admin/encargados', headers=student_headers).status_code, 403)
        self.assertFalse(student['rol_encargado'])
        self.assertIsNone(student['encargado'])

        path = '/api/admin/students/{}/encargado'.format(student_id)
        self.assertEqual(self.client.put(path, json={'tipo': 'erudito'}, headers=self.teacher_two_headers).status_code, 404)
        self.assertEqual(self.client.put(path, json={'tipo': 'erudito'}, headers=student_headers).status_code, 403)
        for invalid_body in ({}, {'tipo': 'erudito', 'extra': 1}):
            self.assertEqual(self.client.put(
                path, json=invalid_body, headers=self.teacher_one_headers,
            ).status_code, 400)
        for invalid in ('inexistente', '', True, [], {}):
            self.assertEqual(self.client.put(
                path, json={'tipo': invalid}, headers=self.teacher_one_headers,
            ).status_code, 400)
        self.assertEqual(self.client.put(
            '/api/admin/students/{}/grupo'.format(student_id),
            json={'grupo': 'Bosque'}, headers=self.teacher_one_headers,
        ).status_code, 200)
        for role in roles:
            response = self.client.put(path, json={'tipo': role['tipo']}, headers=self.teacher_one_headers)
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.json['student']['rol_encargado'])
            self.assertEqual(response.json['student']['encargado'], role)
        with self.app.app_context():
            db.session.remove()
            self.assertEqual(db.session.get(StudentModel, student_id).encargado_tipo, roles[-1]['tipo'])
        profile = self.client.get('/api/students/{}'.format(student_id), headers=student_headers)
        self.assertEqual(profile.json['encargado'], roles[-1])

        compatible = self.client.patch(
            '/api/admin/students/{}'.format(student_id),
            json={'rol_encargado': True}, headers=self.teacher_one_headers,
        )
        self.assertEqual(compatible.json['student']['encargado'], roles[-1])
        cleared = self.client.patch(
            '/api/students/{}'.format(student_id),
            json={'rol_encargado': False}, headers=self.teacher_one_headers,
        )
        self.assertFalse(cleared.json['student']['rol_encargado'])
        self.assertIsNone(cleared.json['student']['encargado'])
        self.assertEqual(self.client.put(
            path, json={'tipo': 'responsable'}, headers=self.teacher_one_headers,
        ).status_code, 200)
        cleared = self.client.put(path, json={'tipo': None}, headers=self.teacher_one_headers)
        self.assertFalse(cleared.json['student']['rol_encargado'])
        self.assertIsNone(cleared.json['student']['encargado'])
        legacy = self.client.patch(
            '/api/admin/students/{}'.format(student_id),
            json={'rol_encargado': True}, headers=self.teacher_one_headers,
        )
        self.assertTrue(legacy.json['student']['rol_encargado'])
        self.assertIsNone(legacy.json['student']['encargado'])
        self.client.put(path, json={'tipo': 'erudito'}, headers=self.teacher_one_headers)
        replacement = {
            'nombre': student['nombre'],
            'curso': student['curso'],
            'grumpidolares': student['grumpidolares'],
            'energias': student['energias'],
            'medallas': student['medallas'],
            'rol_encargado': True,
        }
        updated = self.client.put(
            '/api/admin/students/{}'.format(student_id),
            json=replacement, headers=self.teacher_one_headers,
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json['student']['encargado']['tipo'], 'erudito')
        cleared = self.client.patch(
            '/api/admin/students/{}'.format(student_id),
            json={'rol_encargado': False}, headers=self.teacher_one_headers,
        )
        self.assertFalse(cleared.json['student']['rol_encargado'])
        self.assertIsNone(cleared.json['student']['encargado'])


if __name__ == '__main__':
    unittest.main()