from datetime import datetime, timezone

from app import db


def utc_now():
    return datetime.now(timezone.utc)


class CooperativeMembershipModel(db.Model):
    __tablename__ = 'cooperative_memberships'

    student_id = db.Column(
        db.Integer, db.ForeignKey('students.id', ondelete='CASCADE'), primary_key=True,
    )
    grupo = db.Column(db.String(20), nullable=False)

    def to_dict(self):
        return {'grupo': self.grupo}


class StudentDutyModel(db.Model):
    __tablename__ = 'student_duties'
    __table_args__ = (
        db.CheckConstraint("categoria IN ('clase', 'equipo')", name='check_duty_category'),
    )

    student_id = db.Column(
        db.Integer, db.ForeignKey('students.id', ondelete='CASCADE'), primary_key=True,
    )
    categoria = db.Column(db.String(10), primary_key=True)
    tipo = db.Column(db.String(40), nullable=False)

    def to_dict(self):
        from app.services.encargados import get_encargado
        return get_encargado(self.tipo)


class StudentDutyHistoryModel(db.Model):
    __tablename__ = 'student_duty_history'
    __table_args__ = (
        db.CheckConstraint("categoria IN ('clase', 'equipo')", name='check_history_category'),
    )

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(
        db.Integer, db.ForeignKey('students.id', ondelete='CASCADE'), nullable=False, index=True,
    )
    categoria = db.Column(db.String(10), nullable=False)
    tipo = db.Column(db.String(40), nullable=False)
    ciclo = db.Column(db.Integer, nullable=False)
    assigned_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utc_now)

    def to_dict(self):
        value = self.assigned_at
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return {
            'categoria': self.categoria, 'tipo': self.tipo, 'ciclo': self.ciclo,
            'fecha_asignacion': value.astimezone(timezone.utc).isoformat().replace('+00:00', 'Z'),
        }


class ClassroomRotationModel(db.Model):
    __tablename__ = 'classroom_rotations'

    teacher_id = db.Column(db.Integer, db.ForeignKey('admin_users.id'), primary_key=True)
    center_id = db.Column(db.Integer, db.ForeignKey('centers.id'), primary_key=True)
    curso = db.Column(db.Integer, primary_key=True)
    week_start = db.Column(db.Date, primary_key=True)

    def to_dict(self):
        return {
            'teacher_id': self.teacher_id, 'center_id': self.center_id,
            'curso': self.curso, 'semana': self.week_start.isoformat(),
        }


class ClassroomRotationEventModel(db.Model):
    __tablename__ = 'classroom_rotation_events'

    id = db.Column(db.Integer, primary_key=True)
    teacher_id = db.Column(db.Integer, db.ForeignKey('admin_users.id'), nullable=False, index=True)
    center_id = db.Column(db.Integer, db.ForeignKey('centers.id'), nullable=False)
    curso = db.Column(db.Integer, nullable=False)
    week_start = db.Column(db.Date, nullable=False)
    origen = db.Column(db.String(12), nullable=False)
    rotated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utc_now)

    def to_dict(self):
        value = self.rotated_at
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return {
            'origen': self.origen,
            'fecha': value.astimezone(timezone.utc).isoformat().replace('+00:00', 'Z'),
        }
