import secrets

from app import db


ENERGY_TYPES = (
    'Agua',
    'Fuego',
    'Tierra',
    'Aire',
    'Rayo',
    'Luz',
    'Oscuridad',
    'Vida',
    'Normal',
)


class StudentModel(db.Model):
    __tablename__ = 'students'
    __table_args__ = (
        db.CheckConstraint('curso >= 1 AND curso <= 6', name='check_student_curso'),
        db.CheckConstraint('grumpidolares >= 0', name='check_student_grumpidolares'),
        db.CheckConstraint(
            'avatar_id IS NULL OR (avatar_id >= 1 AND avatar_id <= 5)',
            name='check_student_avatar_id',
        ),
    )

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(100), nullable=False)
    curso = db.Column(db.Integer, nullable=False)
    grumpidolares = db.Column(db.Integer, nullable=False, default=0)
    energias = db.Column(
        db.JSON,
        nullable=False,
        default=lambda: {energy_type: 0 for energy_type in ENERGY_TYPES},
    )
    medallas = db.Column(db.JSON, nullable=False, default=list)
    objetos = db.Column(db.JSON, nullable=False, default=list)
    rol_encargado = db.Column(db.Boolean, nullable=False, default=False)
    encargado_tipo = db.Column(db.String(40), nullable=True)
    notifications_enabled = db.Column(
        db.Boolean, nullable=False, default=True, server_default=db.true(),
    )
    avatar_id = db.Column(db.Integer, nullable=True)
    teacher_id = db.Column(
        db.Integer,
        db.ForeignKey('admin_users.id', ondelete='RESTRICT'),
        nullable=True,
        index=True,
    )
    access_code = db.Column(
        db.String(12),
        unique=True,
        index=True,
        default=lambda: secrets.token_urlsafe(8),
    )
    access_token = db.Column(
        db.String(64),
        unique=True,
        index=True,
        default=lambda: secrets.token_urlsafe(32),
    )
    center_id = db.Column(
        db.Integer,
        db.ForeignKey('centers.id', ondelete='RESTRICT'),
        nullable=True,
        index=True,
    )
    center = db.relationship('CenterModel', back_populates='students')
    teacher = db.relationship('AdminUserModel', back_populates='students')
    credential = db.relationship(
        'StudentCredentialModel',
        back_populates='student',
        cascade='all, delete-orphan',
        uselist=False,
    )
    grumpis = db.relationship(
        'StudentGrumpiModel',
        back_populates='student',
        cascade='all, delete-orphan',
        order_by='StudentGrumpiModel.id',
    )
    object_acquisitions = db.relationship(
        'StudentObjectAcquisitionModel', back_populates='student',
        cascade='all, delete-orphan', order_by='StudentObjectAcquisitionModel.id',
    )
    blog_reads = db.relationship('BlogReadModel', cascade='all, delete-orphan')
    notifications = db.relationship(
        'NotificationModel', back_populates='student', cascade='all, delete-orphan',
    )
    push_subscriptions = db.relationship(
        'PushSubscriptionModel', back_populates='student', cascade='all, delete-orphan',
    )
    cooperative_membership = db.relationship(
        'CooperativeMembershipModel', cascade='all, delete-orphan', uselist=False,
    )
    duties = db.relationship('StudentDutyModel', cascade='all, delete-orphan')
    duty_history = db.relationship('StudentDutyHistoryModel', cascade='all, delete-orphan')

    def to_dict(self):
        from app.services.shop_service import serialize_inventory
        from app.services.encargados import get_encargado

        return {
            'id': self.id,
            'nombre': self.nombre,
            'name': self.nombre,
            'curso': self.curso,
            'grade': self.curso,
            'grumpidolares': self.grumpidolares,
            'energias': self.energias,
            'medallas': self.medallas,
            'objetos': self.objetos,
            'mochila': serialize_inventory(self.objetos),
            'obtenciones_objetos': [entry.to_dict() for entry in self.object_acquisitions],
            'grumpis': [grumpi.to_dict() for grumpi in self.grumpis],
            'rol_encargado': self.rol_encargado,
            'encargado': get_encargado(self.encargado_tipo),
            'grupo_cooperativo': (
                self.cooperative_membership.grupo if self.cooperative_membership else None
            ),
            'encargados': {duty.categoria: duty.to_dict() for duty in self.duties},
            'notifications_enabled': self.notifications_enabled,
            'avatar_id': self.avatar_id,
            'center_id': self.center_id,
        }

    def to_admin_dict(self):
        data = self.to_dict()
        data.update({
            'teacher_id': self.teacher_id,
            'access_code': self.access_code,
            'access_token': self.access_token,
            'pin': self.credential.pin if self.credential else None,
            'pin_configured': bool(self.credential and self.credential.pin_hash),
        })
        return data
