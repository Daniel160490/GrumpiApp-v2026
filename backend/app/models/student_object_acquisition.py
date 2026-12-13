from app import db
from app.models.blog import utc_now


class StudentObjectAcquisitionModel(db.Model):
    __tablename__ = 'student_object_acquisitions'

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(
        db.Integer, db.ForeignKey('students.id', ondelete='CASCADE'),
        nullable=False, index=True,
    )
    item_key = db.Column(db.Text, nullable=False)
    quantity = db.Column(db.Integer, nullable=False)
    acquired_at = db.Column(db.DateTime, nullable=False, default=utc_now)
    student = db.relationship('StudentModel', back_populates='object_acquisitions')

    def to_dict(self):
        return {
            'clave_objeto': self.item_key,
            'cantidad': self.quantity,
            'fecha_obtencion': self.acquired_at.isoformat(timespec='microseconds') + 'Z',
        }
