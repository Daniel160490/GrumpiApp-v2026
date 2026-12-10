from app import db


class CenterModel(db.Model):
    __tablename__ = 'centers'

    id = db.Column(db.Integer, primary_key=True)
    official_code = db.Column(db.String(20), unique=True, nullable=False, index=True)
    name = db.Column(db.String(255), nullable=False, index=True)
    municipality = db.Column(db.String(255), nullable=False, index=True)
    district = db.Column(db.String(255))
    center_type = db.Column(db.String(255))

    admins = db.relationship('AdminUserModel', back_populates='center')
    students = db.relationship('StudentModel', back_populates='center')

    def to_dict(self):
        return {
            'id': self.id,
            'official_code': self.official_code,
            'name': self.name,
            'municipality': self.municipality,
            'district': self.district,
            'center_type': self.center_type,
        }
