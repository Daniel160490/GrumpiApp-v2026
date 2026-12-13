from datetime import datetime, timezone

from app import db


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class BlogPostModel(db.Model):
    __tablename__ = 'blog_posts'
    __table_args__ = (
        db.CheckConstraint('curso >= 1 AND curso <= 6', name='check_blog_post_curso'),
    )

    id = db.Column(db.Integer, primary_key=True)
    teacher_id = db.Column(
        db.Integer, db.ForeignKey('admin_users.id', ondelete='RESTRICT'),
        nullable=False, index=True,
    )
    center_id = db.Column(
        db.Integer, db.ForeignKey('centers.id', ondelete='RESTRICT'),
        nullable=True, index=True,
    )
    curso = db.Column(db.Integer, nullable=False, index=True)
    titulo = db.Column(db.String(200), nullable=False)
    descripcion = db.Column(db.Text, nullable=False)
    imagenes = db.Column(db.JSON, nullable=False, default=list)
    created_at = db.Column(db.DateTime, nullable=False, default=utc_now)
    reads = db.relationship(
        'BlogReadModel', cascade='all, delete-orphan', back_populates='post',
    )
    notifications = db.relationship(
        'NotificationModel', cascade='all, delete-orphan', back_populates='blog_post',
    )

    def to_dict(self):
        return {
            'id': self.id,
            'teacher_id': self.teacher_id,
            'center_id': self.center_id,
            'curso': self.curso,
            'titulo': self.titulo,
            'descripcion': self.descripcion,
            'imagenes': self.imagenes,
            'created_at': self.created_at.isoformat(timespec='microseconds') + 'Z',
        }


class BlogReadModel(db.Model):
    __tablename__ = 'blog_reads'

    post_id = db.Column(
        db.Integer, db.ForeignKey('blog_posts.id', ondelete='CASCADE'),
        primary_key=True,
    )
    student_id = db.Column(
        db.Integer, db.ForeignKey('students.id', ondelete='CASCADE'),
        primary_key=True,
    )
    read_at = db.Column(db.DateTime, nullable=False, default=utc_now)
    post = db.relationship('BlogPostModel', back_populates='reads')
