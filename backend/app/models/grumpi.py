from app import db

class GrumpiModel(db.Model):
    __tablename__ = 'grumpis'

    id = db.Column(db.Integer, primary_key=True)
    trainer_id = db.Column(db.Integer, default=0) 
    nombre = db.Column(db.String(50), nullable=False)
    ps = db.Column(db.Integer, nullable=False)
    n_grumpidex = db.Column(db.String(10), unique=True, nullable=False)
    clase = db.Column(db.String(20), nullable=False) 
    img_general = db.Column(db.String(255))
    img_conseguir = db.Column(db.String(255))
    descripcion = db.Column(db.Text)
    
    ciclo1 = db.Column(db.Text)
    ciclo2 = db.Column(db.Text)
    ciclo3 = db.Column(db.Text)
    
    ataques = db.Column(db.JSON, nullable=False)
    
    tipo = db.Column(db.String(20), nullable=False)  

    def to_dict(self):
        """Convierte el modelo a un diccionario idéntico a tu estructura JSON clásica"""
        return {
            "id": self.id,
            "trainer_id": self.trainer_id,
            "nombre": self.nombre,
            "PS": self.ps,
            "n_grumpidex": self.n_grumpidex,
            "clase": self.clase,
            "img_general": self.img_general,
            "img_conseguir": self.img_conseguir,
            "descripcion": self.descripcion,
            "Ciclo1": self.ciclo1,
            "Ciclo2": self.ciclo2,
            "Ciclo3": self.ciclo3,
            "como_conseguirlo": {
                "Ciclo1": self.ciclo1,
                "Ciclo2": self.ciclo2,
                "Ciclo3": self.ciclo3,
            },
            "ataques": self.ataques,
            "tipo": self.tipo
        }