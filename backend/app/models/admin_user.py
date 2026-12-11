from app import db


class AdminUserModel(db.Model):
    __tablename__ = 'admin_users'
    __table_args__ = (
        db.CheckConstraint("rol IN ('profesor', 'admin')", name='check_admin_user_role'),
    )

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(254), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    rol = db.Column(db.String(20), nullable=False, default='profesor')
    activo = db.Column(db.Boolean, nullable=False, default=True)
    center_id = db.Column(
        db.Integer,
        db.ForeignKey('centers.id', ondelete='RESTRICT'),
        nullable=True,
        index=True,
    )
    center = db.relationship('CenterModel', back_populates='admins')
    students = db.relationship(
        'StudentModel',
        back_populates='teacher',
        order_by='StudentModel.id',
    )

    def to_dict(self):
        return {
            'id': self.id,
            'nombre': self.nombre,
            'email': self.email,
            'rol': self.rol,
            'center_id': self.center_id,
        }
