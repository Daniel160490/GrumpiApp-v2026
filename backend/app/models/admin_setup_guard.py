from app import db


class AdminSetupGuardModel(db.Model):
    __tablename__ = 'admin_setup_guard'
    __table_args__ = (
        db.CheckConstraint('id = 1', name='check_admin_setup_guard_singleton'),
    )

    id = db.Column(db.Integer, primary_key=True)
    lock_version = db.Column(db.Integer, nullable=False, default=0)

    def to_dict(self):
        return {
            'id': self.id,
            'lock_version': self.lock_version,
        }
