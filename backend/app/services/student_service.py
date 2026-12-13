import re

from werkzeug.security import generate_password_hash

from app import db
from app.models.center import CenterModel
from app.models.grumpi import GrumpiModel
from app.models.student import ENERGY_TYPES, StudentModel
from app.models.student_grumpi import StudentGrumpiModel
from app.services.api_errors import APIError
from app.services.auth_service import generate_student_access_credentials


_STUDENT_FIELDS = {
    'nombre',
    'curso',
    'grumpidolares',
    'energias',
    'medallas',
    'objetos',
    'rol_encargado',
    'center_id',
}
_REPLACE_REQUIRED_FIELDS = _STUDENT_FIELDS - {'objetos', 'center_id'}
_PIN_PATTERN = re.compile(r'^[0-9]{4}$')


def normalize_student_payload(data, mode):
    if not isinstance(data, dict):
        raise APIError(400, 'VALIDATION_ERROR', 'El cuerpo debe ser un objeto JSON.')
    if mode not in ('create', 'replace', 'partial'):
        raise ValueError('Modo de normalización de alumno no válido.')

    unknown_fields = set(data) - _STUDENT_FIELDS
    if unknown_fields:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'El cuerpo contiene campos no permitidos.',
            {'fields': sorted(unknown_fields)},
        )

    required_fields = {'nombre', 'curso'} if mode == 'create' else set()
    if mode == 'replace':
        required_fields = _REPLACE_REQUIRED_FIELDS
    if mode == 'partial' and not data:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'Debes proporcionar al menos un campo para actualizar.',
        )
    missing_fields = required_fields - data.keys()
    if missing_fields:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'Faltan campos requeridos.',
            {'fields': sorted(missing_fields)},
        )

    nombre = data.get('nombre')
    if (
        'nombre' in data
        and (
            not isinstance(nombre, str)
            or not nombre.strip()
            or len(nombre.strip()) > 100
        )
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'nombre debe contener entre 1 y 100 caracteres.',
            {'nombre': 'Valor no válido.'},
        )

    curso = data.get('curso')
    if 'curso' in data and (type(curso) is not int or not 1 <= curso <= 6):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'curso debe ser un entero entre 1 y 6.',
            {'curso': 'Valor no válido.'},
        )

    saldo = data.get('grumpidolares', 0)
    if type(saldo) is not int or saldo < 0:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'grumpidolares debe ser un entero no negativo.',
            {'grumpidolares': 'Valor no válido.'},
        )

    energias = data.get('energias', {})
    if not isinstance(energias, dict):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'energias debe ser un objeto.',
            {'energias': 'Valor no válido.'},
        )
    unknown_energy_types = set(energias) - set(ENERGY_TYPES)
    if unknown_energy_types:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'energias contiene tipos no permitidos.',
            {'energias': sorted(unknown_energy_types)},
        )
    missing_energy_types = set(ENERGY_TYPES) - set(energias)
    if mode == 'replace' and missing_energy_types:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'PUT debe incluir los nueve tipos de energía.',
            {'energias': sorted(missing_energy_types)},
        )
    if any(type(amount) is not int or amount < 0 for amount in energias.values()):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'Cada energía debe ser un entero no negativo.',
            {'energias': 'Valores no válidos.'},
        )
    normalized_energies = {
        energy_type: energias.get(energy_type, 0)
        for energy_type in ENERGY_TYPES
    }
    if mode == 'partial' and 'energias' in data:
        normalized_energies = dict(energias)

    medallas = data.get('medallas', [])
    if (
        not isinstance(medallas, list)
        or any(type(medal) is not int or not 1 <= medal <= 9 for medal in medallas)
        or len(medallas) != len(set(medallas))
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'medallas debe contener IDs únicos del 1 al 9.',
            {'medallas': 'Valor no válido.'},
        )

    rol_encargado = data.get('rol_encargado', False)
    if type(rol_encargado) is not bool:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'rol_encargado debe ser booleano.',
            {'rol_encargado': 'Valor no válido.'},
        )

    center_id = data.get('center_id')
    if (
        'center_id' in data
        and (
            center_id is not None
            and (type(center_id) is not int or center_id < 1)
        )
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'center_id debe ser un entero positivo o null.',
            {'center_id': 'Valor no válido.'},
        )
    if center_id is not None and db.session.get(CenterModel, center_id) is None:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'center_id no corresponde a un centro existente.',
            {'center_id': 'Centro no encontrado.'},
        )

    objetos = data.get('objetos', [])
    if not isinstance(objetos, (list, dict)):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'objetos debe ser una lista o un objeto JSON.',
            {'objetos': 'Valor no válido.'},
        )

    if mode == 'create' and (
        saldo != 0
        or any(normalized_energies.values())
        or medallas
        or rol_encargado
        or objetos
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'Los alumnos nuevos deben empezar sin moneda, energías, medallas, objetos ni Grumpis.',
        )

    values = {
        'grumpidolares': saldo,
        'energias': normalized_energies,
        'medallas': medallas,
        'objetos': objetos,
        'rol_encargado': rol_encargado,
    }
    if mode == 'partial':
        normalized = {
            field: value
            for field, value in values.items()
            if field in data
        }
    else:
        normalized = {
            field: value
            for field, value in values.items()
            if field != 'objetos' or 'objetos' in data
        }
    if mode == 'create':
        normalized['objetos'] = []
        access_code, access_token = generate_student_access_credentials()
        normalized['access_code'] = access_code
        normalized['access_token'] = access_token
    if 'nombre' in data:
        normalized['nombre'] = nombre.strip()
    if 'curso' in data:
        normalized['curso'] = curso
    if 'center_id' in data:
        normalized['center_id'] = center_id
    return normalized


def apply_student_changes(student, changes):
    from app.services.classroom_service import clear_duty

    if (
        ('curso' in changes and changes['curso'] != student.curso)
        or ('center_id' in changes and changes['center_id'] != student.center_id)
    ):
        clear_duty(student)
        student.cooperative_membership = None
    if 'objetos' in changes:
        from app.services.shop_service import record_inventory_acquisitions
        record_inventory_acquisitions(student, student.objetos, changes['objetos'])
    for field, value in changes.items():
        setattr(student, field, value)
    if changes.get('rol_encargado') is False:
        clear_duty(student)


def lock_student(student_id):
    # An UPDATE acquires a write lock on SQLite as well as a row lock on PostgreSQL.
    result = db.session.execute(
        db.update(StudentModel).where(StudentModel.id == student_id)
        .values(id=StudentModel.id).execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')
    student = db.session.get(StudentModel, student_id)
    db.session.refresh(student)
    return student


def adjust_student_balances(
    student_id,
    grumpidolares_delta=None,
    energias_delta=None,
):
    if grumpidolares_delta is not None and type(grumpidolares_delta) is not int:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'grumpidolares_delta debe ser un entero.',
            {'grumpidolares_delta': 'Valor no válido.'},
        )
    if energias_delta is None:
        energias_delta = {}
    if not isinstance(energias_delta, dict):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'energias_delta debe ser un objeto.',
            {'energias_delta': 'Valor no válido.'},
        )
    unknown_types = set(energias_delta) - set(ENERGY_TYPES)
    if unknown_types:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'energias_delta contiene tipos desconocidos.',
            {'energias_delta': sorted(unknown_types)},
        )
    if any(type(amount) is not int for amount in energias_delta.values()):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'Cada variación de energía debe ser un entero.',
            {'energias_delta': 'Valores no válidos.'},
        )
    if grumpidolares_delta is None and not energias_delta:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'Indica al menos una variación de moneda o energía.',
        )

    student = lock_student(student_id)

    new_balance = student.grumpidolares + (grumpidolares_delta or 0)
    current_energies = dict(student.energias or {})
    new_energies = {
        energy_type: current_energies.get(energy_type, 0)
        + energias_delta.get(energy_type, 0)
        for energy_type in ENERGY_TYPES
    }
    if new_balance < 0:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'El saldo de Grumpidólares no puede quedar por debajo de cero.',
            {'grumpidolares_delta': 'Saldo insuficiente.'},
        )
    if any(amount < 0 for amount in new_energies.values()):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'Una energía no puede quedar por debajo de cero.',
            {'energias_delta': 'Cantidad insuficiente.'},
        )

    student.grumpidolares = new_balance
    student.energias = new_energies
    return student


def validate_pin_format(pin):
    if not isinstance(pin, str) or not _PIN_PATTERN.fullmatch(pin):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'pin debe contener exactamente cuatro dígitos.',
            {'pin': 'Valor no válido.'},
        )


def hash_pin(pin):
    validate_pin_format(pin)
    return generate_password_hash(pin, method='scrypt')


def assign_grumpi(student_id, n_grumpidex):
    if (
        not isinstance(n_grumpidex, str)
        or not n_grumpidex.strip()
        or len(n_grumpidex.strip()) > 10
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'n_grumpidex debe ser texto de 1 a 10 caracteres.',
            {'n_grumpidex': 'Valor no válido.'},
        )

    student = db.session.get(StudentModel, student_id)
    if student is None:
        raise APIError(404, 'NOT_FOUND', 'Alumno no encontrado.')

    grumpi = GrumpiModel.query.filter_by(
        n_grumpidex=n_grumpidex.strip()
    ).first()
    if grumpi is None:
        raise APIError(404, 'NOT_FOUND', 'Grumpi del catálogo no encontrado.')

    existing = StudentGrumpiModel.query.filter_by(
        student_id=student_id,
        grumpi_id=grumpi.id,
    ).first()
    if existing is not None:
        raise APIError(409, 'CONFLICT', 'El alumno ya tiene esta especie asignada.')

    return StudentGrumpiModel(student_id=student_id, grumpi_id=grumpi.id)


def evolve_grumpi(student_id, student_grumpi_id, target_n_grumpidex):
    if (
        not isinstance(target_n_grumpidex, str)
        or not target_n_grumpidex.strip()
        or len(target_n_grumpidex.strip()) > 10
    ):
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'target_n_grumpidex debe ser texto de 1 a 10 caracteres.',
            {'target_n_grumpidex': 'Valor no válido.'},
        )

    owned_grumpi = db.session.get(StudentGrumpiModel, student_grumpi_id)
    if owned_grumpi is None or owned_grumpi.student_id != student_id:
        raise APIError(404, 'NOT_FOUND', 'Grumpi del alumno no encontrado.')

    target = GrumpiModel.query.filter_by(
        n_grumpidex=target_n_grumpidex.strip()
    ).first()
    if target is None:
        raise APIError(404, 'NOT_FOUND', 'Grumpi destino no encontrado.')
    if target.id == owned_grumpi.grumpi_id:
        raise APIError(409, 'CONFLICT', 'El Grumpi ya pertenece a esa especie.')

    duplicate = StudentGrumpiModel.query.filter_by(
        student_id=student_id,
        grumpi_id=target.id,
    ).first()
    if duplicate is not None:
        raise APIError(409, 'CONFLICT', 'El alumno ya tiene esta especie asignada.')

    return StudentGrumpiModel(student_id=student_id, grumpi_id=target.id)
