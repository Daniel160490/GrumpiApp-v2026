import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { InstallService } from '../../services/install.service';
import { StudentService } from '../../services/student.service';
import { Student } from '../../models/student/student.model';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent', () => {
  let fixture: ComponentFixture<SettingsComponent>;
  let students: jasmine.SpyObj<StudentService>;
  const session = signal<string | null>('student-1');
  const student: Student = {
    id: 1, nombre: 'Ada', name: 'Ada', curso: 3, grade: 3, grumpidolares: 0,
    energias: { Agua: 0, Fuego: 0, Tierra: 0, Aire: 0, Rayo: 0, Luz: 0, Oscuridad: 0, Vida: 0, Normal: 0 },
    medallas: [], objetos: [], rol_encargado: false, center_id: 1, avatar_id: 2
  };

  beforeEach(async () => {
    session.set('student-1');
    students = jasmine.createSpyObj('StudentService', ['getStudent', 'updateAvatar']);
    students.getStudent.and.returnValue(of(student));
    students.updateAvatar.and.returnValue(of({ student: { ...student, avatar_id: 4 } }));
    await TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [
        { provide: StudentService, useValue: students },
        { provide: AuthService, useValue: {
          studentSessionKey: session, getStudentId: () => 1, logout: () => undefined
        } },
        { provide: InstallService, useValue: {
          available: signal(false), installed: signal(false), error: signal(false), install: () => undefined
        } },
        provideRouter([]), provideTranslateService()
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
    fixture.detectChanges();
  });

  it('loads five avatars and persists a selected avatar', () => {
    expect(fixture.nativeElement.querySelectorAll('.avatar-choice').length).toBe(5);
    expect(fixture.componentInstance.selectedAvatar()).toBe(2);
    fixture.componentInstance.selectAvatar(4);
    expect(students.updateAvatar).toHaveBeenCalledOnceWith(1, 4);
    expect(fixture.componentInstance.selectedAvatar()).toBe(4);
  });

  it('keeps the previous selection and reports a failed save', () => {
    students.updateAvatar.and.returnValue(throwError(() => new Error('offline')));
    fixture.componentInstance.selectAvatar(4);
    expect(fixture.componentInstance.selectedAvatar()).toBe(2);
    expect(fixture.componentInstance.avatarError()).toBe('SETTINGS.AVATAR_SAVE_ERROR');
  });

  it('ignores a previous student response when the session changes', () => {
    const pending = new Subject<Student>();
    students.getStudent.and.returnValues(pending, of({ ...student, avatar_id: 5 }));
    fixture.componentInstance.loadAvatar();
    session.set('student-2');
    fixture.detectChanges();
    pending.next(student);
    expect(fixture.componentInstance.selectedAvatar()).toBe(5);
  });
});
