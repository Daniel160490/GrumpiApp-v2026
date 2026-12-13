from flask import Blueprint, current_app, g, jsonify, request
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app import db
from app.models.blog import BlogPostModel, BlogReadModel
from app.models.student import StudentModel
from app.services.api_errors import APIError
from app.services.auth_service import get_authenticated_admin, require_roles


blog_bp = Blueprint('blog', __name__)
_FIELDS = {'curso', 'titulo', 'descripcion', 'imagenes'}


def _validate_payload(data, partial=False):
    if not isinstance(data, dict):
        raise APIError(400, 'VALIDATION_ERROR', 'El cuerpo debe ser un objeto JSON.')
    if set(data) - _FIELDS:
        raise APIError(400, 'VALIDATION_ERROR', 'El cuerpo contiene campos no permitidos.')
    if not data or (not partial and not {'curso', 'titulo', 'descripcion'} <= data.keys()):
        raise APIError(400, 'VALIDATION_ERROR', 'Faltan campos requeridos.')

    result = dict(data)
    if 'curso' in result and (
        type(result['curso']) is not int or not 1 <= result['curso'] <= 6
    ):
        raise APIError(400, 'VALIDATION_ERROR', 'curso debe ser un entero entre 1 y 6.')
    for field in ('titulo', 'descripcion'):
        if field in result:
            value = result[field]
            if not isinstance(value, str) or not value.strip():
                raise APIError(400, 'VALIDATION_ERROR', '{} debe ser texto no vacío.'.format(field))
            result[field] = value.strip()
    if 'titulo' in result and len(result['titulo']) > 200:
        raise APIError(400, 'VALIDATION_ERROR', 'titulo no puede superar 200 caracteres.')
    if 'imagenes' in result:
        images = result['imagenes']
        if (
            not isinstance(images, list)
            or len(images) > 2
            or any(not isinstance(image, str) or not image.strip()
                   or len(image.strip()) > 2048 for image in images)
        ):
            raise APIError(
                400, 'VALIDATION_ERROR',
                'imagenes debe contener hasta dos referencias de imagen no vacías de hasta 2048 caracteres.',
            )
        result['imagenes'] = [image.strip() for image in images]
    return result


def _commit():
    try:
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        current_app.logger.exception('No se pudo guardar el blog')
        raise APIError(500, 'DATABASE_ERROR', 'No se pudo guardar el blog.')


def _own_post(post_id):
    post = BlogPostModel.query.filter_by(
        id=post_id, teacher_id=get_authenticated_admin().id,
    ).first()
    if post is None:
        raise APIError(404, 'NOT_FOUND', 'Entrada no encontrada.')
    return post


def _student_posts():
    student = db.session.get(StudentModel, g.auth_principal['principal_id'])
    if student.teacher_id is None:
        return BlogPostModel.query.filter(db.false())
    return BlogPostModel.query.filter_by(
        teacher_id=student.teacher_id, center_id=student.center_id, curso=student.curso,
    )


def _student_post(post_id):
    post = _student_posts().filter_by(id=post_id).first()
    if post is None:
        raise APIError(404, 'NOT_FOUND', 'Entrada no encontrada.')
    return post


def _ordered(query):
    return query.order_by(BlogPostModel.created_at.desc(), BlogPostModel.id.desc())


@blog_bp.route('/posts', methods=['GET', 'POST'], strict_slashes=False)
@require_roles('profesor', 'admin')
def teacher_posts():
    teacher = get_authenticated_admin()
    if request.method == 'POST':
        data = _validate_payload(request.get_json(silent=True))
        post = BlogPostModel(teacher_id=teacher.id, center_id=teacher.center_id, **data)
        db.session.add(post)
        _commit()
        return jsonify({'post': post.to_dict()}), 201

    query = BlogPostModel.query.filter_by(teacher_id=teacher.id)
    curso = request.args.get('curso')
    if curso is not None:
        if curso not in ('1', '2', '3', '4', '5', '6'):
            raise APIError(400, 'VALIDATION_ERROR', 'curso debe ser un entero entre 1 y 6.')
        query = query.filter_by(curso=int(curso))
    return jsonify({'posts': [post.to_dict() for post in _ordered(query).all()]}), 200


@blog_bp.route('/posts/<int:post_id>', methods=['GET', 'PUT', 'PATCH', 'DELETE'])
@require_roles('profesor', 'admin')
def teacher_post(post_id):
    post = _own_post(post_id)
    if request.method == 'GET':
        return jsonify({'post': post.to_dict()}), 200
    if request.method == 'DELETE':
        db.session.delete(post)
        _commit()
        return '', 204
    data = _validate_payload(request.get_json(silent=True), partial=request.method == 'PATCH')
    if request.method == 'PUT' and 'imagenes' not in data:
        data['imagenes'] = []
    for key, value in data.items():
        setattr(post, key, value)
    _commit()
    return jsonify({'post': post.to_dict()}), 200


@blog_bp.route('/student/posts', methods=['GET'])
@require_roles('student')
def student_posts():
    student_id = g.auth_principal['principal_id']
    read_ids = db.session.query(BlogReadModel.post_id).filter_by(student_id=student_id)
    posts = _ordered(_student_posts()).all()
    read_set = {post_id for (post_id,) in read_ids.all()}
    return jsonify({'posts': [
        dict(post.to_dict(), leida=post.id in read_set) for post in posts
    ]}), 200


@blog_bp.route('/student/unread', methods=['GET'])
@require_roles('student')
def student_unread():
    student_id = g.auth_principal['principal_id']
    read_ids = db.session.query(BlogReadModel.post_id).filter_by(student_id=student_id)
    count = _student_posts().filter(~BlogPostModel.id.in_(read_ids)).count()
    return jsonify({'unread_count': count, 'has_unread': count > 0}), 200


@blog_bp.route('/student/posts/<int:post_id>/read', methods=['POST'])
@require_roles('student')
def mark_student_post_read(post_id):
    post = _student_post(post_id)
    student_id = g.auth_principal['principal_id']
    if db.session.get(BlogReadModel, (post.id, student_id)) is None:
        db.session.add(BlogReadModel(post_id=post.id, student_id=student_id))
        try:
            db.session.commit()
        except IntegrityError:
            db.session.rollback()
            if db.session.get(BlogReadModel, (post.id, student_id)) is None:
                current_app.logger.exception('No se pudo marcar la entrada como leída')
                raise APIError(500, 'DATABASE_ERROR', 'No se pudo marcar la entrada como leída.')
        except SQLAlchemyError:
            db.session.rollback()
            current_app.logger.exception('No se pudo marcar la entrada como leída')
            raise APIError(500, 'DATABASE_ERROR', 'No se pudo marcar la entrada como leída.')
    return jsonify({'post_id': post.id, 'leida': True}), 200
