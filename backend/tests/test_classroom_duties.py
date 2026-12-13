import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier
from unittest.mock import patch
from sqlalchemy.exc import SQLAlchemyError

from app import create_app, db
from app.models.center import CenterModel
from app.models.classroom import ClassroomRotationEventModel, ClassroomRotationModel, StudentDutyHistoryModel
from app.models.student import StudentModel
from app.services.auth_service import create_access_token, create_professor
from app.services.classroom_service import GROUPS, rotate_classroom_now, rotate_due_classrooms


class ClassroomDutiesTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app({
            'TESTING': True,
            'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
            'SQLALCHEMY_DATABASE_URI': 'sqlite://',
            'RATELIMIT_STORAGE_URI': 'memory://',
        })
        self.client = self.app.test_client()
        with self.app.app_context():
            center = CenterModel.query.first()
            teacher = create_professor('Teacher', 'one@example.test', 'password123', 'profesor', center.id)
            other = create_professor('Other', 'two@example.test', 'password123', 'profesor', center.id)
            self.teacher_id = teacher.id
            self.center_id = center.id
            self.headers = {'Authorization': 'Bearer ' + create_access_token('admin', teacher.id, 'profesor')}
            self.other_headers = {'Authorization': 'Bearer ' + create_access_token('admin', other.id, 'profesor')}

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def create_student(self, name='Ada', course=3):
        response = self.client.post('/api/admin/students', json={'nombre': name, 'curso': course}, headers=self.headers)
        self.assertEqual(response.status_code, 201)
        return response.json['student']['id']

    def group(self, student_id, group):
        return self.client.put(
            '/api/admin/students/{}/grupo'.format(student_id),
            json={'grupo': group}, headers=self.headers,
        )

    def duty(self, student_id, category, role):
        return self.client.put(
            '/api/admin/students/{}/encargados/{}'.format(student_id, category),
            json={'tipo': role}, headers=self.headers,
        )

    def test_group_scope_and_simultaneous_roles(self):
        first = self.create_student('First')
        second = self.create_student('Second')
        self.assertEqual(self.group(first, 'Bosque').status_code, 200)
        self.assertEqual(self.group(second, 'Volcán').status_code, 200)
        groups = self.client.get('/api/admin/grupos?curso=3', headers=self.headers)
        self.assertEqual([group['nombre'] for group in groups.json['grupos']], list(GROUPS))
        self.assertEqual(groups.json['grupos'][1]['alumnos'][0]['id'], first)
        self.assertEqual(self.group(first, 'no existe').status_code, 400)
        self.assertEqual(self.client.put(
            '/api/admin/students/{}/grupo'.format(first),
            json={'grupo': 'Bosque'}, headers=self.other_headers,
        ).status_code, 404)
        self.assertEqual(self.duty(first, 'clase', 'erudito').status_code, 200)
        response = self.duty(first, 'equipo', 'policia_cooperativo')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json['student']['encargados']['clase']['tipo'], 'erudito')
        self.assertEqual(response.json['student']['encargados']['equipo']['tipo'], 'policia_cooperativo')
        self.assertEqual(self.duty(second, 'clase', 'erudito').status_code, 409)
        self.assertEqual(self.duty(second, 'equipo', 'policia_cooperativo').status_code, 200)
        self.assertEqual(self.group(first, 'Cielo').json['student']['encargados']['clase']['tipo'], 'erudito')
        self.assertNotIn('equipo', self.client.get(
            '/api/admin/students/{}'.format(first), headers=self.headers,
        ).json['student']['encargados'])

    def test_manual_rotation_status_scope_and_weekly_job(self):
        student = self.create_student()
        self.group(student, 'Bosque')
        path = '/api/admin/encargados/rotacion'
        pending = self.client.get(path + '?curso=3', headers=self.headers)
        self.assertEqual(pending.status_code, 200)
        self.assertEqual(pending.json['estado'], 'pendiente')
        self.assertIsNone(pending.json['ultima_rotacion'])
        self.assertEqual(self.client.get(path + '?curso=7', headers=self.headers).status_code, 400)
        self.assertEqual(self.client.post(path, json={'curso': True}, headers=self.headers).status_code, 400)
        self.assertEqual(self.client.post(path, json={'curso': 3, 'teacher_id': self.teacher_id},
                                          headers=self.other_headers).status_code, 404)
        self.assertEqual(self.client.post(path, json={'curso': 3}).status_code, 401)
        self.assertEqual(self.client.post(path, json={'curso': 3}, headers=self.other_headers).status_code, 404)

        first = self.client.post(path, json={'curso': 3}, headers=self.headers)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json['estado'], 'realizada')
        self.assertEqual(first.json['ultima_rotacion']['origen'], 'manual')
        self.assertIsNotNone(first.json['ultima_rotacion']['fecha'])
        second = self.client.post(path, json={'curso': 3}, headers=self.headers)
        self.assertEqual(second.status_code, 200)
        history = self.client.get(
            '/api/admin/students/{}/encargados/historial'.format(student), headers=self.headers,
        ).json['historial']
        self.assertEqual(len(history), 4)
        self.assertEqual(len({entry['tipo'] for entry in history}), 4)
        with self.app.app_context():
            self.assertEqual(ClassroomRotationModel.query.count(), 1)
            self.assertEqual(ClassroomRotationEventModel.query.count(), 2)
            self.assertEqual(rotate_due_classrooms(), 0)

    def test_failed_manual_rotation_rolls_back_assignments_and_marker(self):
        student = self.create_student()
        self.duty(student, 'clase', 'erudito')
        with patch('app.services.classroom_service.assign_duty', side_effect=SQLAlchemyError('failure')):
            result = self.client.post('/api/admin/encargados/rotacion', json={'curso': 3}, headers=self.headers)
        self.assertEqual(result.status_code, 500)
        with self.app.app_context():
            self.assertEqual(db.session.get(StudentModel, student).encargado_tipo, 'erudito')
            self.assertEqual(StudentDutyHistoryModel.query.count(), 1)
            self.assertEqual(ClassroomRotationModel.query.count(), 0)
            self.assertEqual(ClassroomRotationEventModel.query.count(), 0)

    def test_old_week_marker_has_unknown_source(self):
        self.create_student()
        with self.app.app_context():
            from app.services.classroom_service import madrid_week
            db.session.add(ClassroomRotationModel(
                teacher_id=self.teacher_id, center_id=self.center_id, curso=3,
                week_start=madrid_week(datetime.now(timezone.utc)),
            ))
            db.session.commit()
        status = self.client.get('/api/admin/encargados/rotacion?curso=3', headers=self.headers)
        self.assertEqual(status.json['ultima_rotacion'], {'origen': 'desconocido', 'fecha': None})

    def test_global_admin_can_select_a_teacher_classroom(self):
        self.create_student()
        with self.app.app_context():
            admin = create_professor('Admin', 'admin@example.test', 'password123', 'admin', None)
            headers = {'Authorization': 'Bearer ' + create_access_token('admin', admin.id, 'admin')}
        response = self.client.post('/api/admin/encargados/rotacion', headers=headers, json={
            'curso': 3, 'teacher_id': self.teacher_id, 'center_id': self.center_id,
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json['teacher_id'], self.teacher_id)
        status = self.client.get('/api/admin/encargados/rotacion', headers=headers, query_string={
            'curso': 3, 'teacher_id': self.teacher_id, 'center_id': self.center_id,
        })
        self.assertEqual(status.status_code, 200)
        self.assertEqual(status.headers['Cache-Control'], 'no-store')
        self.assertEqual(status.json['estado'], 'realizada')

    def test_history_blocks_manual_repetition_and_resets_after_five(self):
        student = self.create_student()
        roles = ['responsable', 'erudito', 'jugador', 'cientifico', 'limpiador']
        self.assertEqual(self.duty(student, 'clase', roles[0]).status_code, 200)
        self.assertEqual(self.duty(student, 'clase', roles[0]).status_code, 200)
        self.assertEqual(self.duty(student, 'clase', roles[1]).status_code, 200)
        self.assertEqual(self.duty(student, 'clase', roles[0]).status_code, 409)
        for role in roles[2:]:
            self.assertEqual(self.duty(student, 'clase', role).status_code, 200)
        self.assertEqual(self.duty(student, 'clase', roles[0]).status_code, 200)
        history = self.client.get(
            '/api/admin/students/{}/encargados/historial'.format(student), headers=self.headers,
        ).json['historial']
        self.assertEqual([entry['ciclo'] for entry in history], [1, 1, 1, 1, 1, 2])
        self.assertEqual(self.duty(student, 'equipo', 'policia_cooperativo').status_code, 409)
        self.assertEqual(self.duty(student, 'clase', 'policia_cooperativo').status_code, 400)

    def test_random_assignment_respects_history_and_unique_roles(self):
        first = self.create_student('First')
        second = self.create_student('Second')
        first_role = self.duty(first, 'clase', 'aleatorio').json['student']['encargados']['clase']['tipo']
        second_role = self.duty(second, 'clase', 'aleatorio').json['student']['encargados']['clase']['tipo']
        self.assertNotEqual(first_role, second_role)
        next_role = self.duty(first, 'clase', 'aleatorio').json['student']['encargados']['clase']['tipo']
        self.assertNotIn(next_role, (first_role, second_role))

    def test_partial_classroom_rotation_and_group_isolation(self):
        students = [self.create_student('Student {}'.format(index)) for index in range(7)]
        for student in students[:3]:
            self.group(student, 'Bosque')
        for student in students[3:]:
            self.group(student, 'Volcán')
        with self.app.app_context():
            self.assertEqual(rotate_due_classrooms(datetime(2026, 1, 5, tzinfo=timezone.utc)), 1)
            records = [db.session.get(StudentModel, student) for student in students]
            class_roles = [d.tipo for record in records for d in record.duties if d.categoria == 'clase']
            self.assertEqual(len(class_roles), 5)
            self.assertEqual(len(set(class_roles)), 5)
            for group in ('Bosque', 'Volcán'):
                team_roles = [
                    duty.tipo for record in records if record.cooperative_membership.grupo == group
                    for duty in record.duties if duty.categoria == 'equipo'
                ]
                self.assertEqual(len(team_roles), 3 if group == 'Bosque' else 4)
                self.assertEqual(len(team_roles), len(set(team_roles)))

    def test_weekly_rotation_is_idempotent_and_does_not_repeat_for_five_weeks(self):
        students = [self.create_student('Student {}'.format(index)) for index in range(5)]
        for student in students:
            self.assertEqual(self.group(student, 'Bosque').status_code, 200)
        monday = datetime(2026, 1, 5, 0, 0, tzinfo=timezone.utc)
        with self.app.app_context():
            for week in range(5):
                now = monday + timedelta(weeks=week)
                self.assertEqual(rotate_due_classrooms(now), 1)
                self.assertEqual(rotate_due_classrooms(now), 0)
                db.session.expire_all()
                records = [db.session.get(StudentModel, student) for student in students]
                for category in ('clase', 'equipo'):
                    current = [next(d.tipo for d in record.duties if d.categoria == category) for record in records]
                    self.assertEqual(len(set(current)), 5)
            for student in students:
                entries = StudentDutyHistoryModel.query.filter_by(student_id=student).all()
                for category in ('clase', 'equipo'):
                    selected = [entry.tipo for entry in entries if entry.categoria == category]
                    self.assertEqual(len(set(selected)), 5)
                    self.assertEqual(len(selected), 5)
            self.assertEqual(rotate_due_classrooms(monday + timedelta(weeks=5)), 1)

    def test_changing_course_clears_group_and_duties_but_keeps_history(self):
        student = self.create_student()
        self.group(student, 'Bosque')
        self.duty(student, 'clase', 'erudito')
        response = self.client.patch(
            '/api/admin/students/{}'.format(student), json={'curso': 4}, headers=self.headers,
        )
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json['student']['grupo_cooperativo'])
        self.assertEqual(response.json['student']['encargados'], {})
        self.assertEqual(len(self.client.get(
            '/api/admin/students/{}/encargados/historial'.format(student), headers=self.headers,
        ).json['historial']), 1)

    def test_failed_weekly_rotation_rolls_back_role_and_marker(self):
        student = self.create_student()
        self.duty(student, 'clase', 'erudito')
        now = datetime(2026, 1, 5, tzinfo=timezone.utc)
        with self.app.app_context():
            with patch('app.services.classroom_service.assign_duty', side_effect=SQLAlchemyError('failure')):
                with self.assertRaises(SQLAlchemyError):
                    rotate_due_classrooms(now)
            db.session.expire_all()
            self.assertEqual(db.session.get(StudentModel, student).encargado_tipo, 'erudito')
            self.assertEqual(StudentDutyHistoryModel.query.filter_by(student_id=student).count(), 1)
            self.assertEqual(ClassroomRotationModel.query.count(), 0)
            self.assertEqual(rotate_due_classrooms(now), 1)

    def test_cli_runs_once_per_week_and_skips_unowned_students(self):
        self.create_student()
        with self.app.app_context():
            db.session.add(StudentModel(nombre='Sin profesor', curso=1))
            db.session.commit()
        runner = self.app.test_cli_runner()
        first = runner.invoke(args=['rotate-classroom-duties'])
        second = runner.invoke(args=['rotate-classroom-duties'])
        self.assertEqual(first.exit_code, 0, first.output)
        self.assertIn('Cursos rotados: 1', first.output)
        self.assertEqual(second.exit_code, 0, second.output)
        self.assertIn('Cursos rotados: 0', second.output)

    def test_week_boundary_uses_madrid_timezone(self):
        self.create_student()
        with self.app.app_context():
            before = datetime(2026, 3, 29, 21, 59, tzinfo=timezone.utc)
            after = datetime(2026, 3, 29, 22, 0, tzinfo=timezone.utc)
            self.assertEqual(rotate_due_classrooms(before), 1)
            self.assertEqual(rotate_due_classrooms(after), 1)
            self.assertEqual(rotate_due_classrooms(after), 0)
            self.assertEqual(
                [record.week_start.isoformat() for record in
                 ClassroomRotationModel.query.order_by(ClassroomRotationModel.week_start).all()],
                ['2026-03-23', '2026-03-30'],
            )

    def test_simultaneous_weekly_jobs_rotate_only_once(self):
        with TemporaryDirectory() as directory:
            config = {
                'TESTING': True,
                'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
                'SQLALCHEMY_DATABASE_URI': 'sqlite:///{}'.format(
                    Path(directory, 'rotation.db').as_posix()
                ),
                'RATELIMIT_STORAGE_URI': 'memory://',
            }
            app = create_app(config)
            with app.app_context():
                center = CenterModel.query.first()
                teacher = create_professor('Teacher', 'parallel@example.test', 'password123', 'profesor', center.id)
                db.session.add(StudentModel(
                    nombre='Ada', curso=1, teacher_id=teacher.id, center_id=center.id,
                ))
                db.session.commit()
                db.session.remove()
            barrier = Barrier(2)

            def rotate():
                with app.app_context():
                    barrier.wait(timeout=10)
                    result = rotate_due_classrooms(datetime(2026, 1, 5, tzinfo=timezone.utc))
                    db.session.remove()
                    return result

            with ThreadPoolExecutor(max_workers=2) as executor:
                results = list(executor.map(lambda _: rotate(), range(2)))
            self.assertEqual(sorted(results), [0, 1])
            with app.app_context():
                self.assertEqual(ClassroomRotationModel.query.count(), 1)
                self.assertEqual(StudentDutyHistoryModel.query.count(), 1)
                db.session.remove()
                db.engine.dispose()

    def test_manual_rotation_and_weekly_job_share_the_lock(self):
        with TemporaryDirectory() as directory:
            app = create_app({
                'TESTING': True,
                'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
                'SQLALCHEMY_DATABASE_URI': 'sqlite:///{}'.format(Path(directory, 'mixed.db').as_posix()),
                'RATELIMIT_STORAGE_URI': 'memory://',
            })
            with app.app_context():
                center = CenterModel.query.first()
                teacher = create_professor('Teacher', 'mixed@example.test', 'password123', 'profesor', center.id)
                teacher_id, center_id = teacher.id, center.id
                db.session.add(StudentModel(nombre='Ada', curso=1, teacher_id=teacher_id, center_id=center_id))
                db.session.commit()
                db.session.remove()
            barrier = Barrier(2)
            now = datetime(2026, 1, 5, tzinfo=timezone.utc)

            def rotate(manual):
                with app.app_context():
                    barrier.wait(timeout=10)
                    if manual:
                        rotate_classroom_now(teacher_id, center_id, 1, now)
                    else:
                        rotate_due_classrooms(now)
                    db.session.remove()

            with ThreadPoolExecutor(max_workers=2) as executor:
                list(executor.map(rotate, (True, False)))
            with app.app_context():
                self.assertEqual(ClassroomRotationModel.query.count(), 1)
                events = ClassroomRotationEventModel.query.order_by(ClassroomRotationEventModel.id).all()
                self.assertIn([event.origen for event in events], [
                    ['manual'], ['automatica', 'manual'],
                ])
                self.assertEqual(StudentDutyHistoryModel.query.count(), len(events))
                db.session.remove()
                db.engine.dispose()

    def test_legacy_role_migrates_once_and_survives_restart(self):
        with TemporaryDirectory() as directory:
            config = {
                'TESTING': True,
                'SECRET_KEY': 'test-only-secret-key-for-unit-tests-32chars',
                'SQLALCHEMY_DATABASE_URI': 'sqlite:///{}'.format(
                    Path(directory, 'classroom.db').as_posix()
                ),
                'RATELIMIT_STORAGE_URI': 'memory://',
            }
            app = create_app(config)
            with app.app_context():
                student = StudentModel(nombre='Legado', curso=1, rol_encargado=True, encargado_tipo='erudito')
                db.session.add(student)
                db.session.commit()
                student_id = student.id
                db.session.remove()
                db.engine.dispose()
            for _ in range(2):
                app = create_app(config)
                with app.app_context():
                    student = db.session.get(StudentModel, student_id)
                    self.assertEqual(student.to_dict()['encargados']['clase']['tipo'], 'erudito')
                    self.assertEqual(len(student.duty_history), 1)
                    db.session.remove()
                    db.engine.dispose()
