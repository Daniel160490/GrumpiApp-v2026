import unittest

from werkzeug.security import generate_password_hash

from app import create_app, db
from app.models.admin_user import AdminUserModel
from app.models.grumpi import GrumpiModel
from app.models.student import StudentModel
from app.models.student_credential import StudentCredentialModel
from app.models.student_grumpi import StudentGrumpiModel
from app.services.auth_service import verify_password
from app.services.student_service import hash_pin
from seed import (
    SEED_STUDENTS,
    TEST_ADMIN_EMAIL,
    TEST_ADMIN_PASSWORD,
    seed_data,
)


class SeedTest(unittest.TestCase):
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

    def test_seed_is_idempotent_and_stores_hashed_credentials(self):
        with self.app.app_context():
            seed_data()
            seed_data()

            self.assertEqual(AdminUserModel.query.count(), 1)
            admin = AdminUserModel.query.filter_by(email=TEST_ADMIN_EMAIL).one()
            self.assertTrue(verify_password(admin.password_hash, TEST_ADMIN_PASSWORD))
            self.assertEqual(StudentModel.query.count(), len(SEED_STUDENTS))
            self.assertEqual(GrumpiModel.query.count(), 165)
            self.assertEqual(StudentGrumpiModel.query.count(), len(SEED_STUDENTS))
            self.assertEqual(StudentCredentialModel.query.count(), len(SEED_STUDENTS))

            for seed_student in SEED_STUDENTS:
                student = StudentModel.query.filter_by(
                    nombre=seed_student['nombre']
                ).one()
                credential = StudentCredentialModel.query.filter_by(
                    student_id=student.id
                ).one()
                self.assertNotEqual(credential.pin_hash, seed_student['pin'])
                self.assertTrue(verify_password(credential.pin_hash, seed_student['pin']))
                ownership = StudentGrumpiModel.query.filter_by(
                    student_id=student.id
                ).one()
                self.assertEqual(ownership.grumpi.n_grumpidex, seed_student['n_grumpidex'])
                self.assertEqual(ownership.grumpi.trainer_id, 0)

    def test_seed_does_not_reset_existing_accounts_or_student_data(self):
        with self.app.app_context():
            db.session.add(AdminUserModel(
                nombre='Cuenta conservada',
                email=TEST_ADMIN_EMAIL,
                password_hash=generate_password_hash('ExistingPassword123!', method='scrypt'),
                rol='profesor',
                activo=False,
            ))
            student = StudentModel(
                nombre='Ana Semilla',
                curso=6,
                grumpidolares=999,
            )
            db.session.add(student)
            db.session.flush()
            db.session.add(StudentCredentialModel(
                student_id=student.id,
                pin_hash=hash_pin('9999'),
            ))
            db.session.commit()

            seed_data()

            admin = AdminUserModel.query.filter_by(email=TEST_ADMIN_EMAIL).one()
            saved_student = StudentModel.query.filter_by(nombre='Ana Semilla').one()
            credential = StudentCredentialModel.query.filter_by(
                student_id=saved_student.id
            ).one()
            self.assertEqual(admin.nombre, 'Cuenta conservada')
            self.assertFalse(admin.activo)
            self.assertFalse(verify_password(admin.password_hash, TEST_ADMIN_PASSWORD))
            self.assertEqual(saved_student.curso, 6)
            self.assertEqual(saved_student.grumpidolares, 999)
            self.assertTrue(verify_password(credential.pin_hash, '9999'))

    def test_seed_replaces_legacy_placeholder_catalog_records(self):
        with self.app.app_context():
            grumpi = GrumpiModel.query.filter_by(n_grumpidex='001').one()
            grumpi.nombre = 'Bugi de ejemplo'
            grumpi.ps = 1
            grumpi.descripcion = 'Grumpi de ejemplo creado por backend/seed.py.'
            grumpi.img_general = ''
            db.session.commit()

            seed_data()

            refreshed = GrumpiModel.query.filter_by(n_grumpidex='001').one()
            self.assertEqual(refreshed.nombre, 'BUGI')
            self.assertEqual(refreshed.ps, 100)
            self.assertEqual(
                refreshed.img_general,
                'assets/grumpis/general/001.1.png',
            )
            self.assertIsNone(refreshed.descripcion)


if __name__ == '__main__':
    unittest.main()
