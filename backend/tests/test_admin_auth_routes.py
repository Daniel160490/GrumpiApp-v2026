import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from app import create_app, db
from app.models.grumpi import GrumpiModel
from app.models.student import ENERGY_TYPES, StudentModel
from app.models.student_credential import StudentCredentialModel
from app.models.student_grumpi import StudentGrumpiModel


ADMIN_EMAIL = 'admin@example.test'
ADMIN_PASSWORD = 'StrongAdminPass123!'


def new_student_payload(nombre='Ana García', curso=3, center_id=1):
    return {
        'nombre': nombre,
        'curso': curso,
        'grumpidolares': 0,
        'energias': {energy_type: 0 for energy_type in ENERGY_TYPES},
        'medallas': [],
        'objetos': [],
        'rol_encargado': False,
        'center_id': center_id,
    }


class AdminAuthRoutesTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app({
            'TESTING': True,
            'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
            'SQLALCHEMY_DATABASE_URI': 'sqlite://',
            'RATELIMIT_STORAGE_URI': 'memory://',
            'BOOTSTRAP_ADMIN_EMAIL': ADMIN_EMAIL,
            'BOOTSTRAP_ADMIN_PASSWORD': ADMIN_PASSWORD,
            'BOOTSTRAP_ADMIN_NAME': 'Test Admin',
        })
        self.client = self.app.test_client()
        with self.app.app_context():
            student = StudentModel(nombre='Alumno de prueba', curso=3)
            first_grumpi = GrumpiModel.query.filter_by(n_grumpidex='001').one()
            db.session.add(student)
            db.session.commit()
            self.student_id = student.id
            self.first_grumpi_id = first_grumpi.id

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def admin_headers(self):
        response = self.client.post('/api/auth/login', json={
            'email': ADMIN_EMAIL.upper(),
            'password': ADMIN_PASSWORD,
        })
        self.assertEqual(response.status_code, 200)
        return {'Authorization': 'Bearer ' + response.get_json()['access_token']}

    def test_admin_login_and_student_crud_are_protected_and_validated(self):
        self.assertEqual(self.client.get('/api/admin/students').status_code, 401)
        bad_login = self.client.post('/api/auth/login', json={
            'email': ADMIN_EMAIL,
            'password': 'incorrect-password',
        })
        self.assertEqual(bad_login.status_code, 401)

        headers = self.admin_headers()
        created = self.client.post(
            '/api/admin/students',
            json=new_student_payload(),
            headers=headers,
        )
        self.assertEqual(created.status_code, 201)
        student = created.get_json()['student']
        self.assertEqual(student['name'], student['nombre'])
        self.assertEqual(student['grade'], student['curso'])
        self.assertEqual(student['grumpidolares'], 0)
        self.assertEqual(student['energias'], {
            energy_type: 0 for energy_type in ENERGY_TYPES
        })
        self.assertEqual(student['medallas'], [])
        self.assertEqual(student['objetos'], [])
        self.assertFalse(student['rol_encargado'])

        invalid = new_student_payload(curso=7)
        response = self.client.post(
            '/api/admin/students',
            json=invalid,
            headers=headers,
        )
        self.assertEqual(response.status_code, 400)

        replacement = new_student_payload(nombre='Ana Actualizada', curso=4)
        replacement['grumpidolares'] = 35
        replacement['energias']['Agua'] = 2
        replacement['medallas'] = [1]
        replacement['rol_encargado'] = True
        updated = self.client.put(
            '/api/admin/students/{}'.format(student['id']),
            json=replacement,
            headers=headers,
        )
        self.assertEqual(updated.status_code, 200)
        updated_student = updated.get_json()['student']
        self.assertEqual(updated_student['curso'], 4)
        self.assertEqual(updated_student['grumpidolares'], 35)
        self.assertEqual(updated_student['energias']['Agua'], 2)
        self.assertEqual(updated_student['medallas'], [1])
        self.assertTrue(updated_student['rol_encargado'])

        self.assertEqual(
            self.client.get('/api/admin/students?curso=4', headers=headers)
            .get_json()['students'][0]['nombre'],
            'Ana Actualizada',
        )
        self.assertEqual(
            self.client.delete(
                '/api/admin/students/{}'.format(student['id']),
                headers=headers,
            ).status_code,
            204,
        )

    def test_student_pin_is_hashed_and_quick_login_scoped_to_student(self):
        headers = self.admin_headers()
        set_pin = self.client.put(
            '/api/admin/students/{}/pin'.format(self.student_id),
            json={'pin': '0421'},
            headers=headers,
        )
        self.assertEqual(set_pin.status_code, 200)
        self.assertEqual(set_pin.get_json()['student']['pin'], '0421')
        self.assertTrue(set_pin.get_json()['student']['pin_configured'])

        with self.app.app_context():
            credential = StudentCredentialModel.query.filter_by(
                student_id=self.student_id
            ).one()
            self.assertNotEqual(credential.pin_hash, '0421')
            self.assertTrue(credential.pin_hash.startswith('scrypt:'))
            self.assertEqual(credential.pin, '0421')

        admin_list = self.client.get(
            '/api/admin/students',
            headers=headers,
        ).get_json()['students']
        managed = next(
            student for student in admin_list
            if student['id'] == self.student_id
        )
        self.assertEqual(managed['pin'], '0421')
        self.assertTrue(managed['pin_configured'])

        roster = self.client.get('/api/auth/students?curso=3').get_json()['students']
        self.assertEqual(set(roster[0]), {'id', 'nombre', 'curso', 'center_id'})

        login = self.client.post('/api/auth/students/quick-login', json={
            'student_id': self.student_id,
            'pin': '0421',
        })
        self.assertEqual(login.status_code, 200)
        student_headers = {
            'Authorization': 'Bearer ' + login.get_json()['access_token']
        }
        self.assertEqual(
            self.client.get(
                '/api/students/{}'.format(self.student_id),
                headers=student_headers,
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.get(
                '/api/students/{}/grumpis'.format(self.student_id),
                headers=student_headers,
            ).get_json(),
            {'grumpis': []},
        )
        self.assertEqual(
            self.client.get('/api/admin/students', headers=student_headers).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(
                '/api/students/{}'.format(self.student_id + 1),
                headers=student_headers,
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(
                '/api/students/{}/grumpis'.format(self.student_id + 1),
                headers=student_headers,
            ).status_code,
            403,
        )

        for _ in range(4):
            rejected = self.client.post('/api/auth/students/quick-login', json={
                'student_id': self.student_id,
                'pin': '0000',
            })
            self.assertEqual(rejected.status_code, 401)
        limited = self.client.post('/api/auth/students/quick-login', json={
            'student_id': self.student_id,
            'pin': '0000',
        })
        self.assertEqual(limited.status_code, 429)

    def test_admin_patch_adjusts_student_values_and_inventory(self):
        headers = self.admin_headers()
        endpoint = '/api/admin/students/{}'.format(self.student_id)

        updated = self.client.patch(endpoint, json={
            'grumpidolares': 25,
            'energias': {'Agua': 3},
            'rol_encargado': True,
            'objetos': [{'id': 'sombrero', 'cantidad': 1}],
        }, headers=headers)
        self.assertEqual(updated.status_code, 200)
        student = updated.get_json()['student']
        self.assertEqual(student['grumpidolares'], 25)
        self.assertEqual(student['energias']['Agua'], 3)
        self.assertEqual(student['energias']['Fuego'], 0)
        self.assertTrue(student['rol_encargado'])
        self.assertEqual(student['objetos'], [{'id': 'sombrero', 'cantidad': 1}])

        decreased = self.client.patch(endpoint, json={
            'grumpidolares': 0,
            'energias': {'Agua': 0},
            'rol_encargado': False,
        }, headers=headers)
        self.assertEqual(decreased.status_code, 200)
        student = decreased.get_json()['student']
        self.assertEqual(student['grumpidolares'], 0)
        self.assertEqual(student['energias']['Agua'], 0)
        self.assertFalse(student['rol_encargado'])

        updated_again = self.client.patch(endpoint, json={
            'energias': {'Fuego': 2},
        }, headers=headers)
        self.assertEqual(updated_again.status_code, 200)
        student = updated_again.get_json()['student']
        self.assertEqual(student['energias']['Agua'], 0)
        self.assertEqual(student['energias']['Fuego'], 2)

        replacement = new_student_payload(nombre='Alumno de prueba', curso=3)
        replacement.pop('objetos')
        replaced = self.client.put(endpoint, json=replacement, headers=headers)
        self.assertEqual(replaced.status_code, 200)
        self.assertEqual(
            replaced.get_json()['student']['objetos'],
            [{'id': 'sombrero', 'cantidad': 1}],
        )

        inventory_removed = self.client.patch(endpoint, json={
            'objetos': [],
        }, headers=headers)
        self.assertEqual(inventory_removed.status_code, 200)
        self.assertEqual(inventory_removed.get_json()['student']['objetos'], [])

        empty_patch = self.client.patch(endpoint, json={}, headers=headers)
        self.assertEqual(empty_patch.status_code, 400)

    def test_admin_balance_adjustments_support_addition_and_subtraction(self):
        headers = self.admin_headers()
        endpoint = '/api/admin/students/{}/adjustments'.format(self.student_id)

        added = self.client.post(endpoint, json={
            'grumpidolares_delta': 10,
            'energias_delta': {'Agua': 3},
        }, headers=headers)
        self.assertEqual(added.status_code, 200)
        student = added.get_json()['student']
        self.assertEqual(student['grumpidolares'], 10)
        self.assertEqual(student['energias']['Agua'], 3)

        subtracted = self.client.post(endpoint, json={
            'grumpidolares_delta': -4,
            'energias_delta': {'Agua': -2},
        }, headers=headers)
        self.assertEqual(subtracted.status_code, 200)
        student = subtracted.get_json()['student']
        self.assertEqual(student['grumpidolares'], 6)
        self.assertEqual(student['energias']['Agua'], 1)

        insufficient = self.client.post(endpoint, json={
            'grumpidolares_delta': -7,
            'energias_delta': {'Agua': -2},
        }, headers=headers)
        self.assertEqual(insufficient.status_code, 400)
        unchanged = self.client.get(
            '/api/admin/students/{}'.format(self.student_id),
            headers=headers,
        ).get_json()['student']
        self.assertEqual(unchanged['grumpidolares'], 6)
        self.assertEqual(unchanged['energias']['Agua'], 1)

        batch = self.client.post(endpoint, json={
            'energias_delta': {'Agua': 1_000_000, 'Fuego': 4, 'Tierra': 2},
        }, headers=headers)
        self.assertEqual(batch.status_code, 200)
        energies = batch.json['student']['energias']
        self.assertEqual((energies['Agua'], energies['Fuego'], energies['Tierra']),
                         (1_000_001, 4, 2))
        rejected = self.client.post(endpoint, json={
            'grumpidolares_delta': 100,
            'energias_delta': {'Agua': 8, 'Fuego': -5},
        }, headers=headers)
        self.assertEqual(rejected.status_code, 400)
        unchanged = self.client.get(
            '/api/admin/students/{}'.format(self.student_id), headers=headers,
        ).json['student']
        self.assertEqual(unchanged['energias'], energies)
        self.assertEqual(unchanged['grumpidolares'], 6)

    def test_concurrent_energy_batches_do_not_lose_updates(self):
        from app.services.student_service import adjust_student_balances

        with TemporaryDirectory() as directory:
            path = Path(directory) / 'concurrent.db'
            app = create_app({
                'TESTING': True,
                'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
                'SQLALCHEMY_DATABASE_URI': 'sqlite:///{}'.format(path.as_posix()),
                'RATELIMIT_STORAGE_URI': 'memory://',
            })
            with app.app_context():
                student = StudentModel(nombre='Alumno', curso=1)
                db.session.add(student)
                db.session.commit()
                student_id = student.id
                db.session.remove()
            barrier = Barrier(2)

            def update():
                with app.app_context():
                    barrier.wait(timeout=10)
                    for _ in range(10):
                        adjust_student_balances(student_id, energias_delta={'Agua': 1, 'Fuego': 2})
                        db.session.commit()
                    db.session.remove()

            with ThreadPoolExecutor(max_workers=2) as executor:
                futures = [executor.submit(update) for _ in range(2)]
                for future in futures:
                    future.result(timeout=30)
            with app.app_context():
                student = db.session.get(StudentModel, student_id)
                self.assertEqual(student.energias['Agua'], 20)
                self.assertEqual(student.energias['Fuego'], 40)
                db.session.remove()
                db.engine.dispose()

    def test_assign_and_evolve_use_owned_instance_not_catalog_trainer_id(self):
        headers = self.admin_headers()
        empty_collection = self.client.get(
            '/api/admin/students/{}/grumpis'.format(self.student_id),
            headers=headers,
        )
        self.assertEqual(empty_collection.get_json(), {'grumpis': []})

        assigned = self.client.post(
            '/api/admin/students/{}/grumpis'.format(self.student_id),
            json={'n_grumpidex': '001'},
            headers=headers,
        )
        self.assertEqual(assigned.status_code, 201)
        owned = assigned.get_json()['grumpi']
        self.assertEqual(owned['student_id'], self.student_id)
        self.assertEqual(owned['grumpi_id'], self.first_grumpi_id)
        self.assertTrue(owned['fecha_obtencion'].endswith('Z'))
        self.assertIn('ataques', owned)
        self.assertIn('descripcion', owned)
        owned_id = owned['id']
        self.assertEqual(
            self.client.get(
                '/api/students/{}/grumpis'.format(self.student_id),
                headers=headers,
            ).get_json(),
            {'grumpis': [owned]},
        )
        self.client.put(
            '/api/admin/students/{}/pin'.format(self.student_id),
            json={'pin': '0421'},
            headers=headers,
        )
        student_login = self.client.post('/api/auth/students/quick-login', json={
            'student_id': self.student_id,
            'pin': '0421',
        })
        student_headers = {
            'Authorization': 'Bearer ' + student_login.get_json()['access_token']
        }
        self.assertEqual(
            self.client.get(
                '/api/students/{}/grumpis'.format(self.student_id),
                headers=student_headers,
            ).get_json(),
            {'grumpis': [owned]},
        )

        duplicate = self.client.post(
            '/api/admin/students/{}/grumpis'.format(self.student_id),
            json={'n_grumpidex': '001'},
            headers=headers,
        )
        self.assertEqual(duplicate.status_code, 409)

        evolved = self.client.post(
            '/api/admin/students/{}/grumpis/{}/evolve'.format(
                self.student_id,
                owned_id,
            ),
            json={'target_n_grumpidex': 'E1'},
            headers=headers,
        )
        self.assertEqual(evolved.status_code, 200)
        evolved_grumpi = evolved.get_json()['grumpi']
        self.assertEqual(evolved_grumpi['n_grumpidex'], 'E1')
        self.assertTrue(evolved_grumpi['fecha_obtencion'].endswith('Z'))
        self.assertNotEqual(evolved_grumpi['id'], owned_id)
        profile = self.client.get(
            '/api/students/{}'.format(self.student_id), headers=student_headers,
        ).json
        self.assertEqual(profile['grumpis'], [owned, evolved_grumpi])
        for collection_headers in (headers, student_headers):
            collection = self.client.get(
                '/api/students/{}/grumpis'.format(self.student_id),
                headers=collection_headers,
            ).get_json()['grumpis']
            self.assertEqual(collection, [owned, evolved_grumpi])
        repeated = self.client.post(
            '/api/admin/students/{}/grumpis/{}/evolve'.format(self.student_id, owned_id),
            json={'target_n_grumpidex': 'E1'},
            headers=headers,
        )
        self.assertEqual(repeated.status_code, 409)

        chained = self.client.post(
            '/api/admin/students/{}/grumpis/{}/evolve'.format(
                self.student_id, evolved_grumpi['id'],
            ),
            json={'target_n_grumpidex': '002'},
            headers=headers,
        )
        self.assertEqual(chained.status_code, 200)
        chained_grumpi = chained.get_json()['grumpi']
        self.assertEqual(chained_grumpi['n_grumpidex'], '002')
        self.assertEqual(
            self.client.get(
                '/api/students/{}/grumpis'.format(self.student_id),
                headers=student_headers,
            ).get_json()['grumpis'],
            [owned, evolved_grumpi, chained_grumpi],
        )

        with self.app.app_context():
            catalog_entry = db.session.get(GrumpiModel, self.first_grumpi_id)
            self.assertEqual(catalog_entry.trainer_id, 0)
            self.assertEqual(StudentGrumpiModel.query.count(), 3)

        wrong_owner = self.client.delete(
            '/api/admin/students/{}/grumpis/{}'.format(
                self.student_id + 1,
                owned_id,
            ),
            headers=headers,
        )
        self.assertEqual(wrong_owner.status_code, 404)

        removed = self.client.delete(
            '/api/admin/students/{}/grumpis/{}'.format(
                self.student_id,
                owned_id,
            ),
            headers=headers,
        )
        self.assertEqual(removed.status_code, 204)
        self.assertEqual(
            self.client.get(
                '/api/admin/students/{}/grumpis'.format(self.student_id),
                headers=headers,
            ).get_json(),
            {'grumpis': [evolved_grumpi, chained_grumpi]},
        )


if __name__ == '__main__':
    unittest.main()
