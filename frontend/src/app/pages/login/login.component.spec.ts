import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { provideTranslateService, TranslateLoader, TranslateService } from '@ngx-translate/core';

import { LoginComponent } from './login.component';
import { AuthService } from '../../services/auth.service';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let authService: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', [
      'getSetupStatus',
      'setupFirstAdmin',
      'getLoginStudents',
      'quickLogin'
    ]);
    authService.getSetupStatus.and.returnValue(of({ has_admin: true }));
    authService.setupFirstAdmin.and.returnValue(of(undefined));
    authService.getLoginStudents.and.returnValue(of([]));
    authService.quickLogin.and.returnValue(of(undefined));
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    router.navigate.and.returnValue(Promise.resolve(true));
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        {
          provide: AuthService,
          useValue: authService
        },
        {
          provide: Router,
          useValue: router
        },
        provideTranslateService({
          loader: {
            provide: TranslateLoader,
            useValue: {
              getTranslation: () => of({
                LOGIN: {
                  SUBTITLE: 'Your classroom adventure starts here',
                  CHOOSE_COURSE: 'Choose your grade',
                  COURSE: 'Grade {{ course }}',
                  STAFF_LINK: 'Teacher access'
                }
              })
            }
          }
        })
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    TestBed.inject(TranslateService).use('en').subscribe();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('checks setup before loading the student login roster', () => {
    const calls: string[] = [];
    authService.getSetupStatus.calls.reset();
    authService.getLoginStudents.calls.reset();
    authService.getSetupStatus.and.callFake(() => {
      calls.push('setup-status');
      return of({ has_admin: true });
    });
    authService.getLoginStudents.and.callFake(() => {
      calls.push('student-roster');
      return of([]);
    });

    component.loadSetupStatus();

    expect(authService.getSetupStatus).toHaveBeenCalled();
    expect(calls).toEqual(['setup-status', 'student-roster']);
  });

  it('renders translated login labels and interpolates every course button', () => {
    const buttons = fixture.nativeElement.querySelectorAll(
      '.grid-buttons button'
    ) as NodeListOf<HTMLButtonElement>;
    const labels = Array.from(buttons).map(button => button.textContent?.trim());

    expect(fixture.nativeElement.querySelector('.subtitle').textContent)
      .toContain('Your classroom adventure starts here');
    expect(fixture.nativeElement.querySelector('.step-title').textContent)
      .toContain('Choose your grade');
    expect(labels).toEqual([
      'Grade 1',
      'Grade 2',
      'Grade 3',
      'Grade 4',
      'Grade 5',
      'Grade 6'
    ]);
    expect(fixture.nativeElement.querySelector('.staff-login-link').textContent)
      .toContain('Teacher access');
  });

  it('shows first setup and creates the admin session before navigating to the panel', () => {
    authService.getSetupStatus.and.returnValue(of({ has_admin: false }));
    component.loadSetupStatus();
    expect(component.setupHasAdmin()).toBeFalse();
    expect(authService.getLoginStudents).toHaveBeenCalledTimes(1);

    component.setupName = ' Admin inicial ';
    component.setupEmail = 'admin@example.test';
    component.setupPassword = 'Abc12';
    component.setupPasswordConfirmation = 'Abc12';
    component.setupToken = 'setup-secret';
    component.submitFirstSetup();

    expect(authService.setupFirstAdmin).not.toHaveBeenCalled();
    expect(component.setupErrorMessage()).toBe('LOGIN.SETUP.ERROR.PASSWORD_LENGTH');

    component.setupPassword = 'Abc123';
    component.setupPasswordConfirmation = 'Abc123';
    component.submitFirstSetup();

    expect(authService.setupFirstAdmin).toHaveBeenCalledOnceWith(
      'Admin inicial',
      'admin@example.test',
      'Abc123',
      'setup-secret'
    );
    expect(router.navigate).toHaveBeenCalledWith(['/admin/overview']);
  });

  it('sends the selected student and four-digit PIN to quick login', () => {
    component.selectCurso(2);
    component.selectAlumno({ id: 8, nombre: 'Ada', curso: 2 });
    for (const digit of ['0', '4', '2', '1']) {
      component.pressKey(digit);
    }

    expect(authService.quickLogin).toHaveBeenCalledOnceWith(8, '0421');
  });
});
