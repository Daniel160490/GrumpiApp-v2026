from app import db


class StudentCredentialModel(db.Model):
    __tablename__ = 'student_credentials'

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(
        db.Integer,
        db.ForeignKey('students.id', ondelete='CASCADE'),
        nullable=False,
        unique=True,
    )
    pin_hash = db.Column(db.String(255), nullable=False)
    student = db.relationship('StudentModel', back_populates='credential')

    def to_dict(self):
        return {
            'student_id': self.student_id,
            'pin_configured': bool(self.pin_hash),
        }
