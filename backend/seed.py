"""Seed local test data with ``python seed.py`` from backend/.

The demo credentials are public test data and must never be used in production.
"""

from werkzeug.security import generate_password_hash

from app import create_app, db
from app.models.admin_user import AdminUserModel
from app.models.center import CenterModel
from app.models.grumpi import GrumpiModel
from app.models.student import ENERGY_TYPES, StudentModel
from app.models.student_credential import StudentCredentialModel
from app.models.student_grumpi import StudentGrumpiModel
from app.services.grumpi_catalog_service import seed_grumpi_catalog
from app.services.student_service import hash_pin
from app.services.pin_crypto import encrypt_pin


TEST_ADMIN_EMAIL = 'admin.pruebas@grumpis.local'
TEST_ADMIN_PASSWORD = 'GrumpisTest2026!'

SEED_STUDENTS = (
    {
        'nombre': 'Ana Semilla',
        'curso': 3,
        'pin': '0421',
        'n_grumpidex': '001',
        'grumpidolares': 120,
        'energias': {'Agua': 2, 'Fuego': 1, 'Vida': 3},
        'medallas': [1, 3],
        'rol_encargado': True,
    },
    {
        'nombre': 'Leo Semilla',
        'curso': 5,
        'pin': '1357',
        'n_grumpidex': 'E1',
        'grumpidolares': 45,
        'energias': {'Rayo': 2, 'Tierra': 1},
        'medallas': [2, 6],
        'rol_encargado': False,
    },
)


def seed_data():
    """Create missing sample records while preserving existing user data."""
    seed_grumpi_catalog(force=True)

    center = CenterModel.query.order_by(CenterModel.id).first()
    if center is None:
        raise RuntimeError('No hay centros públicos disponibles para el seed.')

    admin = AdminUserModel.query.filter_by(email=TEST_ADMIN_EMAIL).first()
    if admin is None:
        db.session.add(AdminUserModel(
            nombre='Admin de pruebas',
            email=TEST_ADMIN_EMAIL,
            password_hash=generate_password_hash(
                TEST_ADMIN_PASSWORD,
                method='scrypt',
            ),
            rol='admin',
            activo=True,
            center_id=center.id,
        ))
        db.session.flush()
        admin = AdminUserModel.query.filter_by(email=TEST_ADMIN_EMAIL).one()
    elif admin.center_id is None:
        admin.center_id = center.id

    grumpis_by_index = {
        data['n_grumpidex']: GrumpiModel.query.filter_by(
            n_grumpidex=data['n_grumpidex']
        ).one()
        for data in SEED_STUDENTS
    }

    students_by_name = {}
    for data in SEED_STUDENTS:
        student = StudentModel.query.filter_by(nombre=data['nombre']).first()
        if student is None:
            energies = {energy_type: 0 for energy_type in ENERGY_TYPES}
            energies.update(data['energias'])
            student = StudentModel(
                nombre=data['nombre'],
                curso=data['curso'],
                grumpidolares=data['grumpidolares'],
                energias=energies,
                medallas=list(data['medallas']),
                rol_encargado=data['rol_encargado'],
                teacher_id=admin.id,
                center_id=admin.center_id,
            )
            db.session.add(student)
            db.session.flush()
        students_by_name[data['nombre']] = student

        credential = StudentCredentialModel.query.filter_by(
            student_id=student.id
        ).first()
        if credential is None:
            db.session.add(StudentCredentialModel(
                student_id=student.id,
                pin_hash=hash_pin(data['pin']),
                pin_encrypted=encrypt_pin(data['pin']),
            ))

        grumpi = grumpis_by_index[data['n_grumpidex']]
        owned = StudentGrumpiModel.query.filter_by(
            student_id=student.id,
            grumpi_id=grumpi.id,
        ).first()
        if owned is None:
            db.session.add(StudentGrumpiModel(
                student_id=student.id,
                grumpi_id=grumpi.id,
            ))

    db.session.commit()
    return {
        'admin': admin or AdminUserModel.query.filter_by(email=TEST_ADMIN_EMAIL).one(),
        'students': students_by_name,
    }


def main():
    app = create_app()
    with app.app_context():
        seed_data()
    print('Datos de prueba creados/verificados.')
    print('Admin: {}'.format(TEST_ADMIN_EMAIL))
    print('Contraseña de prueba: {}'.format(TEST_ADMIN_PASSWORD))
    print('PIN de Ana Semilla: 0421')
    print('PIN de Leo Semilla: 1357')


if __name__ == '__main__':
    main()
