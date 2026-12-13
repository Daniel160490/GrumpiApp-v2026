import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from sqlalchemy.exc import SQLAlchemyError

from app import create_app, db
from app.models.grumpi import GrumpiModel
from app.models.student import StudentModel
from app.models.student_grumpi import StudentGrumpiModel


ADMIN_EMAIL = 'admin@example.test'
ADMIN_PASSWORD = 'StrongAdminPass123!'
SECRET_KEY = 'test-only-secret-key-for-unit-tests-32chars'


class StudentShopAndCatalogTest(unittest.TestCase):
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
        with self.app.app_context():
            self.assertEqual(StudentModel.query.count(), 0)
            self.assertEqual(GrumpiModel.query.count(), 165)
        admin_login = self.client.post('/api/auth/login', json={
            'email': ADMIN_EMAIL,
            'password': ADMIN_PASSWORD,
        })
        self.admin_headers = {
            'Authorization': 'Bearer ' + admin_login.get_json()['access_token']
        }
        created = self.client.post(
            '/api/admin/students',
            json={'nombre': 'Ada', 'curso': 4, 'center_id': 1},
            headers=self.admin_headers,
        )
        self.student_id = created.get_json()['student']['id']
        self.client.put(
            '/api/admin/students/{}/pin'.format(self.student_id),
            json={'pin': '0421'},
            headers=self.admin_headers,
        )
        student_login = self.client.post('/api/auth/students/quick-login', json={
            'student_id': self.student_id,
            'pin': '0421',
        })
        self.student_headers = {
            'Authorization': 'Bearer ' + student_login.get_json()['access_token']
        }

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def test_new_student_shop_state_uses_zero_balance_and_empty_inventory(self):
        shop = self.client.get('/api/shop', headers=self.student_headers)

        self.assertEqual(shop.status_code, 200)
        self.assertEqual(shop.get_json()['grumpidolares'], 0)
        self.assertEqual(shop.get_json()['student']['grumpidolares'], 0)
        self.assertEqual(shop.get_json()['student']['objetos'], [])

    def test_session_profile_and_shop_read_the_persisted_balance(self):
        with self.app.app_context():
            student = db.session.get(StudentModel, self.student_id)
            student.grumpidolares = 31
            db.session.commit()

        login = self.client.post('/api/auth/students/quick-login', json={
            'student_id': self.student_id,
            'pin': '0421',
        })
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.get_json()['student']['grumpidolares'], 31)

        profile = self.client.get(
            '/api/students/{}'.format(self.student_id),
            headers=self.student_headers,
        )
        self.assertEqual(profile.get_json()['grumpidolares'], 31)

        shop = self.client.get('/api/shop', headers=self.student_headers)
        self.assertEqual(shop.status_code, 200)
        self.assertEqual(shop.get_json()['grumpidolares'], 31)
        self.assertEqual(shop.get_json()['student']['grumpidolares'], 31)
        self.assertNotEqual(shop.get_json()['grumpidolares'], 1450)

    def test_shop_purchase_charges_server_price_and_updates_inventory(self):
        self.client.patch(
            '/api/admin/students/{}'.format(self.student_id),
            json={'grumpidolares': 7},
            headers=self.admin_headers,
        )

        purchase = self.client.post(
            '/api/shop/purchases',
            json={'item_id': '1'},
            headers=self.student_headers,
        )

        self.assertEqual(purchase.status_code, 200)
        response_student = purchase.get_json()['student']
        self.assertEqual(purchase.get_json()['grumpidolares'], 0)
        self.assertEqual(response_student['grumpidolares'], 0)
        self.assertEqual(response_student['objetos'], [{
            'id': '1',
            'nombre': 'Poción',
            'cantidad': 1,
        }])
        self.assertEqual(response_student['mochila'], [{
            'id': '1', 'nombre': 'Poción', 'cantidad': 1,
            'descripcion': 'Restaura vitalidad de tu Grumpi.', 'icono': '🧪',
        }])
        self.assertEqual(
            self.client.get(
                '/api/students/{}'.format(self.student_id),
                headers=self.student_headers,
            ).get_json()['grumpidolares'],
            0,
        )

    def test_insufficient_balance_and_client_price_cannot_change_balance(self):
        self.client.patch(
            '/api/admin/students/{}'.format(self.student_id),
            json={'grumpidolares': 6},
            headers=self.admin_headers,
        )

        insufficient = self.client.post(
            '/api/shop/purchases',
            json={'item_id': '1'},
            headers=self.student_headers,
        )
        self.assertEqual(insufficient.status_code, 400)
        self.assertEqual(insufficient.get_json()['error']['code'], 'INSUFFICIENT_BALANCE')

        forged_price = self.client.post(
            '/api/shop/purchases',
            json={'item_id': '1', 'cost': 0},
            headers=self.student_headers,
        )
        self.assertEqual(forged_price.status_code, 400)

        profile = self.client.get(
            '/api/students/{}'.format(self.student_id),
            headers=self.student_headers,
        ).get_json()
        self.assertEqual(profile['grumpidolares'], 6)
        self.assertEqual(profile['objetos'], [])

    def test_avatar_selection_is_persistent_and_only_for_own_student(self):
        path = '/api/students/{}/avatar'.format(self.student_id)
        self.assertIsNone(self.client.get(
            '/api/students/{}'.format(self.student_id), headers=self.student_headers,
        ).json['avatar_id'])
        for invalid in (0, 6, True, '1', None):
            self.assertEqual(self.client.put(
                path, json={'avatar_id': invalid}, headers=self.student_headers,
            ).status_code, 400)
        self.assertEqual(self.client.put(path, json={'avatar_id': 5}).status_code, 401)
        self.assertEqual(self.client.put(path, json={'avatar_id': 5}, headers=self.admin_headers).status_code, 403)
        self.assertEqual(self.client.put(
            '/api/students/{}/avatar'.format(self.student_id + 1),
            json={'avatar_id': 5}, headers=self.student_headers,
        ).status_code, 403)
        for avatar_id in range(1, 6):
            self.assertEqual(self.client.put(
                path, json={'avatar_id': avatar_id}, headers=self.student_headers,
            ).status_code, 200)
        with self.app.app_context():
            db.session.remove()
            self.assertEqual(db.session.get(StudentModel, self.student_id).avatar_id, 5)
        profile = self.client.get('/api/students/{}'.format(self.student_id), headers=self.student_headers)
        self.assertEqual(profile.json['avatar_id'], 5)

    def test_inventory_exposes_clear_fields_without_changing_original_data(self):
        with self.app.app_context():
            student = db.session.get(StudentModel, self.student_id)
            student.objetos = {
                '1': 2,
                'custom': {'nombre': 'Mapa', 'cantidad': 3, 'descripcion': 'Pista'},
            }
            db.session.commit()
        profile = self.client.get('/api/students/{}'.format(self.student_id), headers=self.student_headers).json
        self.assertEqual(profile['objetos']['1'], 2)
        self.assertEqual(profile['mochila'], [
            {'id': '1', 'nombre': 'Poción', 'cantidad': 2,
             'descripcion': 'Restaura vitalidad de tu Grumpi.', 'icono': '🧪'},
            {'id': 'custom', 'nombre': 'Mapa', 'cantidad': 3, 'descripcion': 'Pista', 'icono': None},
        ])
        self.assertEqual(profile['obtenciones_objetos'], [])

    def test_inventory_acquisition_batches_cover_all_write_paths(self):
        admin_path = '/api/admin/students/{}'.format(self.student_id)
        student_path = '/api/students/{}'.format(self.student_id)
        self.assertEqual(self.client.patch(
            admin_path, json={'objetos': {'1': 2}, 'grumpidolares': 20},
            headers=self.admin_headers,
        ).status_code, 200)
        self.assertEqual(self.client.post(
            admin_path + '/objects', json={'item_ids': ['1', '1', '2']},
            headers=self.admin_headers,
        ).status_code, 200)
        self.assertEqual(self.client.post(
            '/api/shop/purchases', json={'item_id': '1'}, headers=self.student_headers,
        ).status_code, 200)
        self.assertEqual(self.client.patch(
            student_path, json={'objetos': {'1': 1}}, headers=self.admin_headers,
        ).status_code, 200)
        self.assertEqual(self.client.patch(
            student_path, json={'objetos': {'1': 3}}, headers=self.admin_headers,
        ).status_code, 200)
        profile = self.client.get(student_path, headers=self.student_headers).json
        batches = profile['obtenciones_objetos']
        self.assertEqual([(batch['clave_objeto'], batch['cantidad']) for batch in batches],
                         [('1', 2), ('1', 2), ('2', 1), ('1', 1), ('1', 2)])
        self.assertTrue(all(batch['fecha_obtencion'].endswith('Z') for batch in batches))
        self.assertEqual(profile['mochila'][0]['cantidad'], 3)
        self.assertEqual(self.client.post(
            admin_path + '/objects', json={'item_ids': ['1', 'bad']},
            headers=self.admin_headers,
        ).status_code, 404)
        self.assertEqual(self.client.get(
            student_path, headers=self.student_headers,
        ).json['obtenciones_objetos'], batches)

    def test_inventory_acquisition_rolls_back_with_failed_save(self):
        with patch.object(db.session, 'commit', side_effect=SQLAlchemyError('test')):
            result = self.client.post(
                '/api/admin/students/{}/objects'.format(self.student_id),
                json={'item_ids': ['1']}, headers=self.admin_headers,
            )
        self.assertEqual(result.status_code, 500)
        profile = self.client.get(
            '/api/students/{}'.format(self.student_id), headers=self.student_headers,
        ).json
        self.assertEqual(profile['objetos'], [])
        self.assertEqual(profile['obtenciones_objetos'], [])

    def test_catalog_returns_every_grumpi_field_and_acquisition_requirements(self):
        for index, code in enumerate(('Z1', 'Z2')):
            response = self.client.post('/api/grumpis/', json={
                'nombre': 'Grumpi {}'.format(index),
                'PS': 100 + index,
                'n_grumpidex': code,
                'clase': 'basico',
                'tipo': 'Vida',
                'img_general': 'general/{}.png'.format(code),
                'img_conseguir': 'how-to/{}.png'.format(code),
                'descripcion': 'Descripción {}'.format(index),
                'Ciclo1': 'Reto de ciclo 1',
                'Ciclo2': 'Reto de ciclo 2',
                'Ciclo3': 'Reto de ciclo 3',
                'ataques': [{'nombre': 'Impulso', 'efecto': 'Avanza', 'tipo': 'Vida'}],
            }, headers=self.admin_headers)
            self.assertEqual(response.status_code, 201)

        catalog = self.client.get('/api/grumpis').get_json()
        grumpis_by_code = {grumpi['n_grumpidex']: grumpi for grumpi in catalog}
        grumpi = grumpis_by_code['Z1']
        self.assertEqual(grumpi['nombre'], 'Grumpi 0')
        self.assertEqual(grumpi['PS'], 100)
        self.assertEqual(grumpi['clase'], 'basico')
        self.assertEqual(grumpi['tipo'], 'Vida')
        self.assertEqual(grumpi['img_general'], 'general/Z1.png')
        self.assertEqual(grumpi['ataques'], [
            {'nombre': 'Impulso', 'efecto': 'Avanza', 'tipo': 'Vida'}
        ])
        self.assertEqual(grumpi['descripcion'], 'Descripción 0')
        self.assertEqual(grumpi['img_conseguir'], 'how-to/Z1.png')
        self.assertEqual(grumpi['como_conseguirlo'], {
            'Ciclo1': 'Reto de ciclo 1',
            'Ciclo2': 'Reto de ciclo 2',
            'Ciclo3': 'Reto de ciclo 3',
        })

    def test_catalog_root_and_preflight_accept_localhost_and_loopback_origins(self):
        response = self.client.post('/api/grumpis', json={
            'nombre': 'No asignado',
            'PS': 90,
            'n_grumpidex': 'U1',
            'clase': 'basico',
            'tipo': 'Agua',
            'Ciclo1': 'Reto real de obtención',
            'ataques': [],
        }, headers=self.admin_headers)
        self.assertEqual(response.status_code, 201)

        for path in ('/api/grumpis', '/api/grumpis/'):
            catalog = self.client.get(
                path,
                headers={'Origin': 'http://127.0.0.1:4200'},
            )
            self.assertEqual(catalog.status_code, 200)
            self.assertEqual(
                catalog.headers.get('Access-Control-Allow-Origin'),
                'http://127.0.0.1:4200',
            )
            catalog_by_code = {
                entry['n_grumpidex']: entry for entry in catalog.get_json()
            }
            self.assertIn('U1', catalog_by_code)
            self.assertEqual(
                catalog_by_code['U1']['como_conseguirlo']['Ciclo1'],
                'Reto real de obtención',
            )

        preflight = self.client.options('/api/grumpis', headers={
            'Origin': 'http://127.0.0.1:4200',
            'Access-Control-Request-Method': 'GET',
            'Access-Control-Request-Headers': 'authorization',
        })
        self.assertEqual(preflight.status_code, 200)
        self.assertEqual(
            preflight.headers.get('Access-Control-Allow-Origin'),
            'http://127.0.0.1:4200',
        )
        self.assertIn('GET', preflight.headers['Access-Control-Allow-Methods'])
        self.assertIn('authorization', preflight.headers['Access-Control-Allow-Headers'].lower())

        post_preflight = self.client.options('/api/grumpis/', headers={
            'Origin': 'http://localhost:4200',
            'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'authorization,content-type',
        })
        self.assertEqual(post_preflight.status_code, 200)
        self.assertEqual(
            post_preflight.headers.get('Access-Control-Allow-Origin'),
            'http://localhost:4200',
        )
        self.assertIn('POST', post_preflight.headers['Access-Control-Allow-Methods'])

    def test_catalog_bootstraps_all_real_cards_without_student_assignments(self):
        catalog = self.client.get('/api/grumpis').get_json()
        expected_codes = {
            '{:03d}'.format(index) for index in range(1, 161)
        } | {'E1', 'E2', 'E3', 'E4', 'E5'}
        self.assertEqual(
            {entry['n_grumpidex'] for entry in catalog},
            expected_codes,
        )

        catalog_by_code = {
            entry['n_grumpidex']: entry for entry in catalog
        }
        self.assertEqual(catalog_by_code['011']['nombre'], 'DRAGREN')
        self.assertEqual(catalog_by_code['020']['tipo'], 'Luz')
        self.assertEqual(catalog_by_code['061']['PS'], 120)
        self.assertEqual(catalog_by_code['E2']['nombre'], 'RATTEKING')
        self.assertEqual(
            catalog_by_code['022']['img_general'],
            'assets/grumpis/general/022.\u200e1.png',
        )

        assets_root = Path(__file__).resolve().parents[2] / 'frontend' / 'src'
        for entry in catalog:
            for field in ('img_general', 'img_conseguir'):
                self.assertTrue(
                    (assets_root / Path(*entry[field].split('/'))).is_file(),
                    '{} has a missing {}'.format(entry['n_grumpidex'], field),
                )

        with self.app.app_context():
            self.assertEqual(StudentModel.query.count(), 1)
            self.assertEqual(
                db.session.query(StudentModel).filter_by(nombre='Ada').count(),
                1,
            )
            self.assertEqual(StudentGrumpiModel.query.count(), 0)
            self.assertEqual(
                GrumpiModel.query.filter(GrumpiModel.trainer_id != 0).count(),
                0,
            )

    def test_catalog_bootstrap_does_not_overwrite_existing_catalog(self):
        with TemporaryDirectory() as temp_directory:
            database_uri = 'sqlite:///{}'.format(
                (Path(temp_directory) / 'catalog.db').as_posix()
            )
            app_config = {
                'TESTING': True,
                'SECRET_KEY': SECRET_KEY,
                'SQLALCHEMY_DATABASE_URI': database_uri,
                'RATELIMIT_STORAGE_URI': 'memory://',
                'BOOTSTRAP_ADMIN_EMAIL': ADMIN_EMAIL,
                'BOOTSTRAP_ADMIN_PASSWORD': ADMIN_PASSWORD,
            }
            first_app = create_app(app_config)
            with first_app.app_context():
                grumpi = GrumpiModel.query.filter_by(n_grumpidex='001').one()
                grumpi.nombre = 'Catálogo personalizado'
                db.session.commit()
                db.session.remove()
                db.engine.dispose()

            restarted_app = create_app(app_config)
            with restarted_app.app_context():
                preserved = GrumpiModel.query.filter_by(n_grumpidex='001').one()
                self.assertEqual(preserved.nombre, 'Catálogo personalizado')
                db.session.remove()
                db.engine.dispose()

    def test_collection_endpoints_accept_optional_trailing_slash(self):
        for path in ('/api/students', '/api/students/'):
            response = self.client.get(path, headers=self.admin_headers)
            self.assertEqual(response.status_code, 200)

        for path in ('/api/admin/students', '/api/admin/students/'):
            response = self.client.get(path, headers=self.admin_headers)
            self.assertEqual(response.status_code, 200)
            self.assertIn('students', response.get_json())

        for path in ('/api/students', '/api/students/'):
            created = self.client.post(path, json={
                'nombre': 'Alumno {}'.format(path.endswith('/')),
                'curso': 2,
                'center_id': 1,
            }, headers=self.admin_headers)
            self.assertEqual(created.status_code, 201)

        for path in ('/api/admin/students', '/api/admin/students/'):
            created = self.client.post(path, json={
                'nombre': 'Admin alumno {}'.format(path.endswith('/')),
                'curso': 2,
                'center_id': 1,
            }, headers=self.admin_headers)
            self.assertEqual(created.status_code, 201)


if __name__ == '__main__':
    unittest.main()
