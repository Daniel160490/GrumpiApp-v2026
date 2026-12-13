import unittest
import sqlite3
from pathlib import Path
from tempfile import TemporaryDirectory

from sqlalchemy import inspect

from app import create_app, db
from app.models.center import CenterModel


SECRET_KEY = 'test-only-secret-key-for-unit-tests-32chars'


class CentersTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app({
            'TESTING': True,
            'SECRET_KEY': SECRET_KEY,
            'SQLALCHEMY_DATABASE_URI': 'sqlite://',
            'RATELIMIT_STORAGE_URI': 'memory://',
        })
        self.client = self.app.test_client()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def test_center_catalog_is_seeded_idempotently(self):
        with self.app.app_context():
            self.assertEqual(CenterModel.query.count(), 2078)
            first = CenterModel.query.filter_by(official_code='28000029').one()
            self.assertEqual(first.name, 'SAN BLAS')
            self.assertEqual(first.municipality, 'Ajalvir')

            from app.services.center_service import seed_public_centers
            self.assertEqual(seed_public_centers(), 2078)
            self.assertEqual(CenterModel.query.count(), 2078)

    def test_center_search_is_accent_insensitive_and_limited(self):
        response = self.client.get('/api/centers', query_string={
            'q': 'alcala',
        })
        self.assertEqual(response.status_code, 200)
        centers = response.get_json()['centers']
        self.assertGreater(len(centers), 0)
        self.assertTrue(all(
            'alcal' in center['municipality'].casefold()
            for center in centers
        ))

        code_response = self.client.get('/api/centers', query_string={
            'q': '28000029',
        })
        self.assertEqual(code_response.status_code, 200)
        self.assertEqual(
            code_response.get_json()['centers'][0]['official_code'],
            '28000029',
        )

        limited = self.client.get('/api/centers', query_string={'q': 'Madrid'})
        self.assertEqual(limited.status_code, 200)
        self.assertEqual(len(limited.get_json()['centers']), 30)

    def test_center_search_handles_empty_and_long_queries(self):
        empty = self.client.get('/api/centers')
        self.assertEqual(empty.status_code, 200)
        self.assertEqual(empty.get_json(), {'centers': []})

        invalid = self.client.get('/api/centers', query_string={'q': 'x' * 101})
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(
            invalid.get_json()['error']['code'],
            'VALIDATION_ERROR',
        )

    def test_existing_tables_receive_center_foreign_keys(self):
        with TemporaryDirectory() as temp_directory:
            database_path = Path(temp_directory) / 'legacy.db'
            connection = sqlite3.connect(database_path)
            connection.executescript("""
                CREATE TABLE admin_users (
                    id INTEGER PRIMARY KEY,
                    nombre VARCHAR(100) NOT NULL,
                    email VARCHAR(254) NOT NULL UNIQUE,
                    password_hash VARCHAR(255) NOT NULL,
                    rol VARCHAR(20) NOT NULL,
                    activo BOOLEAN NOT NULL
                );
                CREATE TABLE students (
                    id INTEGER PRIMARY KEY,
                    nombre VARCHAR(100) NOT NULL,
                    curso INTEGER NOT NULL,
                    grumpidolares INTEGER NOT NULL,
                    energias JSON NOT NULL,
                    medallas JSON NOT NULL,
                    objetos JSON NOT NULL,
                    rol_encargado BOOLEAN NOT NULL
                );
                CREATE TABLE student_credentials (
                    id INTEGER PRIMARY KEY,
                    student_id INTEGER NOT NULL UNIQUE,
                    pin_hash VARCHAR(255) NOT NULL,
                    FOREIGN KEY (student_id) REFERENCES students(id)
                );
                CREATE TABLE student_grumpis (
                    id INTEGER PRIMARY KEY,
                    student_id INTEGER NOT NULL,
                    grumpi_id INTEGER NOT NULL
                );
                INSERT INTO students (
                    nombre, curso, grumpidolares, energias, medallas,
                    objetos, rol_encargado
                ) VALUES (
                    'Alumno legado', 3, 0, '{}', '[]', '[]', 1
                );
                INSERT INTO student_grumpis (id, student_id, grumpi_id) VALUES (1, 1, 1);
            """)
            connection.close()

            legacy_app = create_app({
                'TESTING': True,
                'SECRET_KEY': SECRET_KEY,
                'SQLALCHEMY_DATABASE_URI': 'sqlite:///{}'.format(
                    database_path.as_posix()
                ),
                'RATELIMIT_STORAGE_URI': 'memory://',
            })
            with legacy_app.app_context():
                inspector = inspect(db.engine)
                for table_name in ('admin_users', 'students'):
                    columns = {
                        column['name']
                        for column in inspector.get_columns(table_name)
                    }
                    self.assertIn('center_id', columns)
                    index_names = {
                        index['name']
                        for index in inspector.get_indexes(table_name)
                    }
                    self.assertIn('ix_{}_center_id'.format(table_name), index_names)
                student_columns = {
                    column['name']
                    for column in inspector.get_columns('students')
                }
                self.assertTrue({
                    'teacher_id',
                    'access_code',
                    'access_token',
                    'avatar_id',
                    'encargado_tipo',
                    'notifications_enabled',
                }.issubset(student_columns))
                credential_columns = {
                    column['name']
                    for column in inspector.get_columns('student_credentials')
                }
                self.assertIn('pin_encrypted', credential_columns)
                self.assertIn('acquired_at', {
                    column['name'] for column in inspector.get_columns('student_grumpis')
                })
                from app.models.student import StudentModel
                legacy = StudentModel.query.filter_by(
                    nombre='Alumno legado'
                ).one()
                self.assertTrue(legacy.access_code)
                self.assertTrue(legacy.access_token)
                self.assertIsNone(legacy.avatar_id)
                self.assertTrue(legacy.rol_encargado)
                self.assertIsNone(legacy.encargado_tipo)
                self.assertTrue(legacy.notifications_enabled)
                self.assertIsNone(legacy.grumpis[0].to_dict()['fecha_obtencion'])
                self.assertEqual(legacy.to_dict()['obtenciones_objetos'], [])
                legacy.encargado_tipo = 'erudito'
                legacy.notifications_enabled = False
                db.session.commit()
                db.session.remove()
                db.engine.dispose()
            legacy_app = create_app({
                'TESTING': True,
                'SECRET_KEY': SECRET_KEY,
                'SQLALCHEMY_DATABASE_URI': 'sqlite:///{}'.format(
                    database_path.as_posix()
                ),
                'RATELIMIT_STORAGE_URI': 'memory://',
            })
            with legacy_app.app_context():
                legacy = StudentModel.query.filter_by(nombre='Alumno legado').one()
                self.assertTrue(legacy.rol_encargado)
                self.assertEqual(legacy.encargado_tipo, 'erudito')
                self.assertFalse(legacy.notifications_enabled)
                db.session.remove()
                db.engine.dispose()


if __name__ == '__main__':
    unittest.main()
