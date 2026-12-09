from app import db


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
    student = db.relationship('StudentModel', back_populates='grumpis')
    grumpi = db.relationship('GrumpiModel')

    def to_dict(self):
        return {
            'id': self.id,
            'student_id': self.student_id,
            'n_grumpidex': self.grumpi.n_grumpidex,
            'nombre': self.grumpi.nombre,
            'tipo': self.grumpi.tipo,
            'PS': self.grumpi.ps,
            'clase': self.grumpi.clase,
            'img_general': self.grumpi.img_general,
        }
