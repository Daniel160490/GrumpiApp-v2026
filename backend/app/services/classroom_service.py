import random
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from flask import current_app
from sqlalchemy import update
from sqlalchemy.exc import SQLAlchemyError

from app import db
from app.models.admin_user import AdminUserModel
from app.models.classroom import (
    ClassroomRotationEventModel, ClassroomRotationModel, CooperativeMembershipModel,
    StudentDutyHistoryModel, StudentDutyModel,
)
from app.models.student import StudentModel
from app.services.api_errors import APIError
from app.services.encargados import ENCARGADOS, get_encargado, validate_encargado_type
from app.services.notification_service import deliver_push_notifications, queue_notification

GROUPS = ('Volcán', 'Bosque', 'Cielo', 'Desierto', 'Océano', 'Gélido')
CATEGORIES = ('clase', 'equipo')


def lock_classroom(teacher_id):
    if teacher_id is None:
        raise APIError(409, 'TEACHER_REQUIRED', 'El alumno debe tener profesor asignado.')
    result = db.session.execute(
        update(AdminUserModel).where(AdminUserModel.id == teacher_id)
        .values(activo=AdminUserModel.activo)
    )
    if result.rowcount != 1:
        raise APIError(409, 'TEACHER_REQUIRED', 'El profesor del alumno no existe.')


def validate_classroom(student):
    if student.teacher_id is None or student.center_id is None:
        raise APIError(409, 'CLASSROOM_REQUIRED', 'El alumno necesita profesor y centro asignados.')


def migrate_legacy_duties():
    from app.services.student_service import lock_student

    students = StudentModel.query.filter(StudentModel.encargado_tipo.isnot(None)).order_by(
        StudentModel.teacher_id, StudentModel.id,
    ).all()
    try:
        for student in students:
            if student.teacher_id is not None:
                lock_classroom(student.teacher_id)
            student = lock_student(student.id)
            db.session.expire(student, ['duties', 'duty_history'])
            if student.encargado_tipo is None:
                continue
            role = get_encargado(student.encargado_tipo)
            category = role['categoria']
            if not any(duty.categoria == category for duty in student.duties):
                student.duties.append(StudentDutyModel(categoria=category, tipo=role['tipo']))
                student.duty_history.append(StudentDutyHistoryModel(
                    categoria=category, tipo=role['tipo'], ciclo=1,
                ))
        db.session.commit()
    except (SQLAlchemyError, APIError):
        db.session.rollback()
        raise


def available_types(student, category):
    roles = [role['tipo'] for role in ENCARGADOS if role['categoria'] == category]
    entries = [entry for entry in student.duty_history if entry.categoria == category]
    cycle = max((entry.ciclo for entry in entries), default=1)
    used = {entry.tipo for entry in entries if entry.ciclo == cycle}
    if len(used) == len(roles):
        cycle += 1
        used = set()
    return cycle, [role for role in roles if role not in used]


def current_duty(student, category):
    return next((duty for duty in student.duties if duty.categoria == category), None)


def refresh_legacy_duty(student, preferred=None):
    if preferred is not None:
        student.encargado_tipo = preferred
    elif student.duties:
        student.encargado_tipo = student.duties[0].tipo
    else:
        student.encargado_tipo = None
    student.rol_encargado = bool(student.duties)


def clear_duty(student, category=None):
    for duty in list(student.duties):
        if category is None or duty.categoria == category:
            student.duties.remove(duty)
    if not any(duty.tipo == student.encargado_tipo for duty in student.duties):
        refresh_legacy_duty(student)
    else:
        student.rol_encargado = True


def set_group(student, group):
    if group is not None and group not in GROUPS:
        raise APIError(400, 'VALIDATION_ERROR', 'El grupo cooperativo no es válido.')
    current = student.cooperative_membership
    if (current.grupo if current else None) == group:
        return
    clear_duty(student, 'equipo')
    if group is None:
        student.cooperative_membership = None
    elif current:
        current.grupo = group
    else:
        student.cooperative_membership = CooperativeMembershipModel(grupo=group)


def same_scope_students(student, category):
    validate_classroom(student)
    query = StudentModel.query.filter_by(
        teacher_id=student.teacher_id, center_id=student.center_id, curso=student.curso,
    )
    if category == 'equipo':
        if not student.cooperative_membership:
            raise APIError(409, 'GROUP_REQUIRED', 'El alumno necesita un grupo cooperativo.')
        query = query.join(CooperativeMembershipModel).filter(
            CooperativeMembershipModel.grupo == student.cooperative_membership.grupo,
        )
    return query.order_by(StudentModel.id).all()


def assign_duty(student, category, role_type, check_occupancy=True):
    if category not in CATEGORIES:
        raise APIError(400, 'VALIDATION_ERROR', 'La categoría no es válida.')
    validate_encargado_type(role_type)
    if role_type is None or get_encargado(role_type)['categoria'] != category:
        raise APIError(400, 'VALIDATION_ERROR', 'El encargado no pertenece a la categoría.')
    scope = same_scope_students(student, category)
    current = current_duty(student, category)
    if current and current.tipo == role_type:
        return None
    cycle, available = available_types(student, category)
    if role_type not in available:
        raise APIError(409, 'ROLE_ALREADY_ASSIGNED', 'El alumno ya recibió ese rol en este ciclo.')
    if check_occupancy and any(
        other.id != student.id and current_duty(other, category)
        and current_duty(other, category).tipo == role_type
        for other in scope
    ):
        raise APIError(409, 'ROLE_OCCUPIED', 'El rol ya está asignado en este ámbito.')
    if current:
        current.tipo = role_type
    else:
        student.duties.append(StudentDutyModel(categoria=category, tipo=role_type))
    student.duty_history.append(StudentDutyHistoryModel(
        categoria=category, tipo=role_type, ciclo=cycle,
    ))
    refresh_legacy_duty(student, role_type)
    return queue_notification(student, 'encargado')


def assign_random(student, category):
    if category not in CATEGORIES:
        raise APIError(400, 'VALIDATION_ERROR', 'La categoría no es válida.')
    scope = same_scope_students(student, category)
    occupied = {
        duty.tipo for other in scope if other.id != student.id
        for duty in other.duties if duty.categoria == category
    }
    current = current_duty(student, category)
    if current:
        occupied.add(current.tipo)
    _cycle, available = available_types(student, category)
    candidates = [role for role in available if role not in occupied]
    if not candidates:
        raise APIError(409, 'NO_ROLE_AVAILABLE', 'No hay encargos disponibles sin repetir.')
    return assign_duty(student, category, random.choice(candidates))


def _match_roles(students, category):
    roles = [role['tipo'] for role in ENCARGADOS if role['categoria'] == category]
    random.shuffle(roles)
    eligible = {}
    for role in roles:
        candidates = [student for student in students if role in available_types(student, category)[1]]
        random.shuffle(candidates)
        eligible[role] = candidates
    by_student = {}

    def match(role, visited):
        for student in eligible[role]:
            if student.id in visited:
                continue
            visited.add(student.id)
            if student.id not in by_student or match(by_student[student.id][0], visited):
                by_student[student.id] = (role, student)
                return True
        return False

    for role in roles:
        match(role, set())
    return list(by_student.values())


def rotate_classroom(students):
    notifications = []
    for student in students:
        clear_duty(student)
    for category in CATEGORIES:
        if category == 'clase':
            scopes = [students]
        else:
            scopes = [
                [student for student in students if student.cooperative_membership
                 and student.cooperative_membership.grupo == group]
                for group in GROUPS
            ]
        for scope in scopes:
            for role, student in _match_roles(scope, category):
                notifications.append(assign_duty(student, category, role, check_occupancy=False))
    return notifications


def madrid_week(now):
    local_date = now.astimezone(ZoneInfo('Europe/Madrid')).date()
    return local_date - timedelta(days=local_date.weekday())


def rotation_status(teacher_id, center_id, curso, now=None):
    week = madrid_week(now or datetime.now(timezone.utc))
    marker = db.session.get(ClassroomRotationModel, (teacher_id, center_id, curso, week))
    event = ClassroomRotationEventModel.query.filter_by(
        teacher_id=teacher_id, center_id=center_id, curso=curso, week_start=week,
    ).order_by(ClassroomRotationEventModel.id.desc()).first()
    return {
        'teacher_id': teacher_id, 'center_id': center_id, 'curso': curso,
        'semana': week.isoformat(), 'estado': 'realizada' if marker else 'pendiente',
        'ultima_rotacion': event.to_dict() if event else (
            {'origen': 'desconocido', 'fecha': None} if marker else None
        ),
    }


def rotate_classroom_now(teacher_id, center_id, curso, now=None):
    lock_classroom(teacher_id)
    now = now or datetime.now(timezone.utc)
    week = madrid_week(now)
    students = StudentModel.query.filter_by(
        teacher_id=teacher_id, center_id=center_id, curso=curso,
    ).order_by(StudentModel.id).all()
    if not students:
        raise APIError(404, 'NOT_FOUND', 'No hay alumnos en este curso.')
    notices = rotate_classroom(students)
    if db.session.get(ClassroomRotationModel, (teacher_id, center_id, curso, week)) is None:
        db.session.add(ClassroomRotationModel(
            teacher_id=teacher_id, center_id=center_id, curso=curso, week_start=week,
        ))
    db.session.add(ClassroomRotationEventModel(
        teacher_id=teacher_id, center_id=center_id, curso=curso,
        week_start=week, origen='manual', rotated_at=now,
    ))
    db.session.commit()
    status = rotation_status(teacher_id, center_id, curso, now)
    deliver_push_notifications(notices)
    return status


def rotate_due_classrooms(now=None):
    now = now or datetime.now(timezone.utc)
    week_start = madrid_week(now)
    classrooms = db.session.query(
        StudentModel.teacher_id, StudentModel.center_id, StudentModel.curso,
    ).filter(
        StudentModel.teacher_id.isnot(None), StudentModel.center_id.isnot(None),
    ).distinct().order_by(StudentModel.teacher_id, StudentModel.center_id, StudentModel.curso).all()
    db.session.commit()
    rotated = 0
    for teacher_id, center_id, curso in classrooms:
        try:
            lock_classroom(teacher_id)
            key = (teacher_id, center_id, curso, week_start)
            if db.session.get(ClassroomRotationModel, key):
                db.session.rollback()
                continue
            students = StudentModel.query.filter_by(
                teacher_id=teacher_id, center_id=center_id, curso=curso,
            ).order_by(StudentModel.id).all()
            notices = rotate_classroom(students)
            db.session.add(ClassroomRotationModel(
                teacher_id=teacher_id, center_id=center_id, curso=curso, week_start=week_start,
            ))
            db.session.add(ClassroomRotationEventModel(
                teacher_id=teacher_id, center_id=center_id, curso=curso,
                week_start=week_start, origen='automatica', rotated_at=now,
            ))
            db.session.commit()
            deliver_push_notifications(notices)
            rotated += 1
        except (SQLAlchemyError, APIError):
            db.session.rollback()
            current_app.logger.exception('No se pudo rotar el curso %s del profesor %s', curso, teacher_id)
            raise
    return rotated
