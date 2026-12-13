from app import db
from app.models.blog import utc_now


class StudentGrumpiModel(db.Model):
    __tablename__ = 'student_grumpis'
    __table_args__ = (
        db.UniqueConstraint('student_id', 'grumpi_id', name='uq_student_grumpi_species'),
    )

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(
        db.Integer,
        db.ForeignKey('students.id', ondelete='CASCADE'),
        nullable=False,
        index=True,
    )
    grumpi_id = db.Column(
        db.Integer,
        db.ForeignKey('grumpis.id', ondelete='RESTRICT'),
        nullable=False,
    )
    acquired_at = db.Column(db.DateTime, nullable=True, default=utc_now)
    student = db.relationship('StudentModel', back_populates='grumpis')
    grumpi = db.relationship('GrumpiModel')

    def to_dict(self):
        data = self.grumpi.to_dict()
        data.update({
            'id': self.id, 'grumpi_id': self.grumpi_id, 'student_id': self.student_id,
            'fecha_obtencion': (
                self.acquired_at.isoformat(timespec='microseconds') + 'Z'
                if self.acquired_at else None
            ),
        })
        return data
