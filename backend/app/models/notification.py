from app import db
from app.models.blog import utc_now


class NotificationModel(db.Model):
    __tablename__ = 'student_notifications'

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(
        db.Integer, db.ForeignKey('students.id', ondelete='CASCADE'),
        nullable=False, index=True,
    )
    tipo = db.Column(db.String(20), nullable=False)
    titulo = db.Column(db.String(120), nullable=False)
    mensaje = db.Column(db.String(300), nullable=False)
    destino = db.Column(db.String(100), nullable=False)
    blog_post_id = db.Column(
        db.Integer, db.ForeignKey('blog_posts.id', ondelete='CASCADE'),
        nullable=True, index=True,
    )
    created_at = db.Column(db.DateTime, nullable=False, default=utc_now)
    read_at = db.Column(db.DateTime, nullable=True)
    student = db.relationship('StudentModel', back_populates='notifications')
    blog_post = db.relationship('BlogPostModel', back_populates='notifications')

    def to_dict(self):
        return {
            'id': self.id,
            'tipo': self.tipo,
            'titulo': self.titulo,
            'mensaje': self.mensaje,
            'destino': self.destino,
            'blog_post_id': self.blog_post_id,
            'created_at': self.created_at.isoformat(timespec='microseconds') + 'Z',
            'leida': self.read_at is not None,
        }


class PushSubscriptionModel(db.Model):
    __tablename__ = 'student_push_subscriptions'

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(
        db.Integer, db.ForeignKey('students.id', ondelete='CASCADE'),
        nullable=False, index=True,
    )
    endpoint = db.Column(db.String(1500), nullable=False, unique=True)
    p256dh = db.Column(db.String(90), nullable=False)
    auth = db.Column(db.String(24), nullable=False)
    student = db.relationship('StudentModel', back_populates='push_subscriptions')
