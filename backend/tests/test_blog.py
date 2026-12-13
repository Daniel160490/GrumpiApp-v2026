import unittest
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

from app import create_app, db
from app.models.blog import BlogReadModel
from app.models.center import CenterModel
from app.models.student import StudentModel
from app.services.auth_service import create_access_token, create_professor


def image_file(image_format='PNG'):
    output = BytesIO()
    Image.new('RGB', (2, 2), 'red').save(output, format=image_format)
    output.seek(0)
    return output


class BlogTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app({
            'TESTING': True,
            'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
            'SQLALCHEMY_DATABASE_URI': 'sqlite://',
            'RATELIMIT_STORAGE_URI': 'memory://',
        })
        self.client = self.app.test_client()
        with self.app.app_context():
            centers = CenterModel.query.order_by(CenterModel.id).limit(2).all()
            self.center_id, self.other_center_id = [center.id for center in centers]
            teacher = create_professor('Uno', 'uno@example.test', 'password', 'profesor', self.center_id)
            other = create_professor('Dos', 'dos@example.test', 'password', 'profesor', self.center_id)
            self.teacher_id, self.other_id = teacher.id, other.id
            student = StudentModel(nombre='Alumno', curso=3, teacher_id=teacher.id, center_id=self.center_id)
            peer = StudentModel(nombre='Compañero', curso=3, teacher_id=teacher.id, center_id=self.center_id)
            wrong_center = StudentModel(
                nombre='Otro centro', curso=3, teacher_id=teacher.id, center_id=self.other_center_id,
            )
            db.session.add_all([student, peer, wrong_center])
            db.session.commit()
            self.student_id, self.peer_id = student.id, peer.id
            self.teacher = self.headers('admin', teacher.id, 'profesor')
            self.other = self.headers('admin', other.id, 'profesor')
            self.student = self.headers('student', student.id, 'student')
            self.peer = self.headers('student', peer.id, 'student')
            self.wrong_center = self.headers('student', wrong_center.id, 'student')

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def headers(self, principal_type, principal_id, role):
        return {'Authorization': 'Bearer ' + create_access_token(principal_type, principal_id, role)}

    def create_post(self, headers=None, **changes):
        payload = {'curso': 3, 'titulo': 'Título', 'descripcion': 'Descripción'}
        payload.update(changes)
        return self.client.post('/api/blog/posts', json=payload, headers=headers or self.teacher)

    def test_create_validate_and_manage_own_posts(self):
        for images in ([], ['una'], ['una', 'dos']):
            response = self.create_post(imagenes=images)
            self.assertEqual(response.status_code, 201)
            self.assertEqual(response.json['post']['imagenes'], images)
            self.assertTrue(response.json['post']['created_at'].endswith('Z'))
        post_id = response.json['post']['id']
        self.assertEqual(self.create_post().json['post']['imagenes'], [])
        for changes in (
            {'imagenes': ['a', 'b', 'c']}, {'imagenes': None}, {'imagenes': ['']},
            {'curso': 0}, {'curso': True}, {'titulo': ' '}, {'teacher_id': self.other_id},
        ):
            self.assertEqual(self.create_post(**changes).status_code, 400)
        self.assertEqual(self.client.get('/api/blog/posts?curso=7', headers=self.teacher).status_code, 400)
        self.assertEqual(len(self.client.get('/api/blog/posts?curso=2', headers=self.teacher).json['posts']), 0)
        self.assertEqual(self.client.get('/api/blog/posts', headers=self.other).json['posts'], [])
        path = '/api/blog/posts/{}'.format(post_id)
        for method in ('get', 'delete'):
            self.assertEqual(getattr(self.client, method)(path, headers=self.other).status_code, 404)
        self.assertEqual(self.client.patch(path, json={'titulo': 'Ajeno'}, headers=self.other).status_code, 404)
        self.assertEqual(self.client.patch(path, json={'curso': 2}, headers=self.teacher).json['post']['curso'], 2)
        updated = self.client.put(path, json={
            'curso': 1, 'titulo': 'Reemplazo', 'descripcion': 'Contenido',
        }, headers=self.teacher)
        self.assertEqual(updated.json['post']['imagenes'], [])
        self.assertEqual(self.client.delete(path, headers=self.teacher).status_code, 204)
        self.assertEqual(self.client.get(path, headers=self.teacher).status_code, 404)
        self.assertEqual(self.client.get('/api/blog/posts').status_code, 401)
        self.assertEqual(self.client.get('/api/blog/posts', headers=self.student).status_code, 403)

    def test_student_scope_and_independent_persistent_reads(self):
        own = self.create_post().json['post']['id']
        different_grade = self.create_post(curso=4).json['post']['id']
        different_teacher = self.create_post(headers=self.other).json['post']['id']
        listing = self.client.get('/api/blog/student/posts', headers=self.student)
        self.assertEqual([(p['id'], p['leida']) for p in listing.json['posts']], [(own, False)])
        self.assertEqual(self.client.get('/api/blog/student/posts', headers=self.wrong_center).json['posts'], [])
        self.assertEqual(self.client.get('/api/blog/student/unread', headers=self.student).json,
                         {'unread_count': 1, 'has_unread': True})
        for post_id in (different_grade, different_teacher, 999999):
            self.assertEqual(self.client.post(
                '/api/blog/student/posts/{}/read'.format(post_id), headers=self.student,
            ).status_code, 404)
        path = '/api/blog/student/posts/{}/read'.format(own)
        for _ in range(2):
            self.assertEqual(self.client.post(path, headers=self.student).status_code, 200)
        self.assertEqual(self.client.get('/api/blog/student/unread', headers=self.student).json,
                         {'unread_count': 0, 'has_unread': False})
        self.assertEqual(self.client.get('/api/blog/student/unread', headers=self.peer).json['unread_count'], 1)
        self.assertTrue(self.client.get('/api/blog/student/posts', headers=self.student).json['posts'][0]['leida'])
        new_id = self.create_post().json['post']['id']
        self.assertEqual(self.client.get('/api/blog/student/unread', headers=self.student).json['unread_count'], 1)
        with self.app.app_context():
            self.assertIsNotNone(db.session.get(BlogReadModel, (own, self.student_id)))
            student = db.session.get(StudentModel, self.student_id)
            student.curso = 4
            db.session.commit()
        self.assertEqual([p['id'] for p in self.client.get(
            '/api/blog/student/posts', headers=self.student,
        ).json['posts']], [different_grade])
        self.assertEqual(self.client.post(
            '/api/blog/student/posts/{}/read'.format(new_id), headers=self.student,
        ).status_code, 404)
        self.assertEqual(self.client.get('/api/blog/student/unread', headers=self.teacher).status_code, 403)
        self.client.delete('/api/blog/posts/{}'.format(own), headers=self.teacher)
        with self.app.app_context():
            self.assertIsNone(db.session.get(BlogReadModel, (own, self.student_id)))

    def test_deleting_student_removes_only_their_reads(self):
        post_id = self.create_post().json['post']['id']
        path = '/api/blog/student/posts/{}/read'.format(post_id)
        self.client.post(path, headers=self.student)
        self.client.post(path, headers=self.peer)
        response = self.client.delete(
            '/api/admin/students/{}'.format(self.student_id), headers=self.teacher,
        )
        self.assertEqual(response.status_code, 204)
        with self.app.app_context():
            self.assertIsNone(db.session.get(BlogReadModel, (post_id, self.student_id)))
            self.assertIsNotNone(db.session.get(BlogReadModel, (post_id, self.peer_id)))

    def test_file_upload_update_limits_and_student_access(self):
        created = self.client.post('/api/blog/posts', data={
            'curso': '3', 'titulo': 'Con foto', 'descripcion': 'Descripción',
            'archivos': (image_file(), 'foto.png'),
        }, headers=self.teacher, content_type='multipart/form-data')
        self.assertEqual(created.status_code, 201)
        post = created.json['post']
        self.assertTrue(post['imagenes'][0].startswith('data:image/png;base64,'))
        self.assertEqual(
            self.client.get('/api/blog/student/posts', headers=self.student).json['posts'][0]['imagenes'],
            post['imagenes'],
        )
        self.assertEqual(self.client.get('/api/blog/student/posts', headers=self.wrong_center).json['posts'], [])
        path = '/api/blog/posts/{}'.format(post['id'])
        self.assertEqual(self.client.patch(path, data={
            'archivos': (image_file('JPEG'), 'foto.jpg'),
        }, headers=self.other, content_type='multipart/form-data').status_code, 404)
        updated = self.client.patch(path, data={
            'archivos': (image_file('JPEG'), 'foto.jpg'),
        }, headers=self.teacher, content_type='multipart/form-data')
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(len(updated.json['post']['imagenes']), 2)
        self.assertTrue(updated.json['post']['imagenes'][1].startswith('data:image/jpeg;base64,'))
        overflow = self.client.patch(path, data={
            'archivos': (image_file(), 'tercera.png'),
        }, headers=self.teacher, content_type='multipart/form-data')
        self.assertEqual(overflow.status_code, 400)
        self.assertEqual(len(self.client.get(path, headers=self.teacher).json['post']['imagenes']), 2)
        replaced = self.client.put(path, data={
            'curso': '3', 'titulo': 'Cambiado', 'descripcion': 'Texto',
            'archivos': (image_file(), 'nueva.png'),
        }, headers=self.teacher, content_type='multipart/form-data')
        self.assertEqual(len(replaced.json['post']['imagenes']), 1)
        retained = self.client.patch(path, json={
            'imagenes': replaced.json['post']['imagenes'],
        }, headers=self.teacher)
        self.assertEqual(retained.status_code, 200)

    def test_rejects_bad_images_and_oversized_uploads_atomically(self):
        broken = image_file().getvalue()[:-10]
        too_wide = BytesIO()
        Image.new('RGB', (4097, 1), 'red').save(too_wide, format='PNG')
        too_wide.seek(0)
        for upload in (
            (BytesIO(b'not an image'), 'fake.png'),
            (BytesIO(broken), 'broken.png'),
            (too_wide, 'wide.png'),
            (BytesIO(b'x' * (2 * 1024 * 1024 + 1)), 'big.png'),
        ):
            response = self.client.post('/api/blog/posts', data={
                'curso': '3', 'titulo': 'Título', 'descripcion': 'Texto',
                'archivos': upload,
            }, headers=self.teacher, content_type='multipart/form-data')
            self.assertEqual(response.status_code, 400)
            response.request.environ['wsgi.input'].close()
        self.assertEqual(self.create_post(imagenes=['data:image/png;base64,ZmFrZQ==']).status_code, 400)
        self.assertEqual(self.create_post(imagenes=['data:image/svg+xml;base64,PHN2Zz4=']).status_code, 400)
        three = self.client.post('/api/blog/posts', data={
            'curso': '3', 'titulo': 'Título', 'descripcion': 'Texto',
            'archivos': [(image_file(), '1.png'), (image_file(), '2.png'), (image_file(), '3.png')],
        }, headers=self.teacher, content_type='multipart/form-data')
        self.assertEqual(three.status_code, 400)
        too_large = self.client.post(
            '/api/blog/posts', data=b'x' * (6 * 1024 * 1024 + 1),
            headers=self.teacher, content_type='application/json',
        )
        self.assertEqual(too_large.status_code, 413)
        self.assertEqual(self.client.get('/api/blog/posts', headers=self.teacher).json['posts'], [])

    def test_uploaded_images_survive_application_restart(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'blog.db'
            config = {
                'TESTING': True,
                'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
                'SQLALCHEMY_DATABASE_URI': 'sqlite:///{}'.format(path.as_posix()),
                'RATELIMIT_STORAGE_URI': 'memory://',
            }
            app = create_app(config)
            with app.app_context():
                teacher = create_professor('Autora', 'autora@example.test', 'password', 'profesor', 1)
                headers = self.headers('admin', teacher.id, 'profesor')
            response = app.test_client().post('/api/blog/posts', data={
                'curso': '1', 'titulo': 'Persistente', 'descripcion': 'Texto',
                'archivos': (image_file(), 'foto.png'),
            }, headers=headers, content_type='multipart/form-data')
            self.assertEqual(response.status_code, 201)
            expected = response.json['post']['imagenes']
            with app.app_context():
                db.session.remove()
                db.engine.dispose()
            restarted = create_app(config)
            response = restarted.test_client().get('/api/blog/posts', headers=headers)
            self.assertEqual(response.json['posts'][0]['imagenes'], expected)
            with restarted.app_context():
                db.session.remove()
                db.engine.dispose()


if __name__ == '__main__':
    unittest.main()
