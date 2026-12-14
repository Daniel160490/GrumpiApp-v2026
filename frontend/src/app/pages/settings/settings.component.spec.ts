import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { InstallService } from '../../services/install.service';
import { StudentService } from '../../services/student.service';
import { Student } from '../../models/student/student.model';
import { SettingsComponent } from './settings.component';
import { NotificationService } from '../../services/notification.service';
import { ThemeService } from '../../services/theme.service';
import { UpdateService } from '../../services/update.service';
import { expectDarkContrast } from '../../shared/theme-contrast-testing';

describe('SettingsComponent', () => {
  let fixture: ComponentFixture<SettingsComponent>;
  let students: jasmine.SpyObj<StudentService>;
  const updateAvailable = signal(false);
  const updateNotes = signal<{ es: string[]; en: string[] } | null>(null);
  let reload: jasmine.Spy;
  const session = signal<string | null>('student-1');
  const student: Student = {
    id: 1, nombre: 'Ada', name: 'Ada', curso: 3, grade: 3, grumpidolares: 0,
    energias: { Agua: 0, Fuego: 0, Tierra: 0, Aire: 0, Rayo: 0, Luz: 0, Oscuridad: 0, Vida: 0, Normal: 0 },
    medallas: [], objetos: [], rol_encargado: false, center_id: 1, avatar_id: 2
  };

  beforeEach(async () => {
    session.set('student-1');
    updateAvailable.set(false);
    updateNotes.set(null);
    reload = jasmine.createSpy('reload');
    students = jasmine.createSpyObj('StudentService', ['getStudent', 'updateAvatar']);
    students.getStudent.and.returnValue(of(student));
    students.updateAvatar.and.returnValue(of({ student: { ...student, avatar_id: 4 } }));
    await TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [
        { provide: StudentService, useValue: students },
        { provide: AuthService, useValue: {
          studentSessionKey: session, getStudentId: () => 1, logout: () => '/acceso/personal-token?student_id=1'
        } },
        { provide: InstallService, useValue: {
          available: signal(false), installed: signal(false), error: signal(false), install: () => undefined
        } },
        { provide: NotificationService, useValue: {
          enabled: signal(true), busy: signal(false), error: signal(null),
          pushMessage: signal(null), pushActivating: signal(false),
          loadPreference: () => undefined, setEnabled: () => undefined
        } },
        { provide: ThemeService, useValue: { dark: signal(false), toggle: () => undefined } },
        { provide: UpdateService, useValue: {
          checking: signal(false), available: updateAvailable, error: signal(false),
          checked: signal(true), notes: updateNotes, check: () => Promise.resolve(), reload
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

  it('returns to the personal student access on logout', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    fixture.componentInstance.logOut();
    expect(navigate).toHaveBeenCalledOnceWith('/acceso/personal-token?student_id=1');
  });

  it('keeps settings text readable in dark mode', () => {
    expectDarkContrast(fixture.nativeElement, ['.settings-card h2', '.settings-card p', '.install-card li']);
  });

  it('shows the push failure while keeping in-app notifications enabled and retryable', () => {
    const notifications = TestBed.inject(NotificationService);
    const retry = spyOn(notifications, 'setEnabled');
    notifications.pushMessage.set('SETTINGS.PUSH_IOS_INSTALL');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog[open]').textContent)
      .toContain('SETTINGS.PUSH_IOS_INSTALL');
    expect(fixture.nativeElement.querySelector('[aria-pressed="true"].toggle-btn')).not.toBeNull();
    const retryButton = Array.from(fixture.nativeElement.querySelectorAll('button'))
      .find(button => (button as HTMLButtonElement).textContent?.includes('SETTINGS.PUSH_RETRY')) as HTMLButtonElement;
    expect(retryButton).toBeDefined();
    retryButton.click();
    expect(retry).toHaveBeenCalledOnceWith(true);
  });

  it('shows progress after activating push and exposes any resulting error', () => {
    const notifications = TestBed.inject(NotificationService);
    spyOn(notifications, 'setEnabled').and.callFake(async () => {
      notifications.busy.set(true);
      notifications.pushActivating.set(true);
    });
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.push-actions .install-btn');
    button.click();
    fixture.detectChanges();
    expect(button.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('.push-actions [role=status]').textContent)
      .toContain('SETTINGS.PUSH_ACTIVATING');
    notifications.busy.set(false);
    notifications.pushActivating.set(false);
    notifications.pushMessage.set('SETTINGS.PUSH_KEY_LOAD_ERROR');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog[open]').textContent)
      .toContain('SETTINGS.PUSH_KEY_LOAD_ERROR');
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

  it('shows the new release notes and applies the update on request', () => {
    updateAvailable.set(true);
    updateNotes.set({ es: ['Primera mejora', 'Segunda mejora'], en: ['First improvement', 'Second improvement'] });
    fixture.detectChanges();
    const card: HTMLElement = fixture.nativeElement.querySelector('.update-card');
    expect(Array.from(card.querySelectorAll('li')).map(item => item.textContent?.trim()))
      .toEqual(['Primera mejora', 'Segunda mejora']);
    const button = card.querySelector<HTMLButtonElement>('.install-btn');
    expect(button).not.toBeNull();
    button?.click();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
