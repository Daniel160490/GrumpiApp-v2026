import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { convertToParamMap } from '@angular/router';
import { provideTranslateService, TranslateLoader, TranslateService } from '@ngx-translate/core';

import { LoginComponent } from './login.component';
import { AuthService } from '../../services/auth.service';
import { CenterService } from '../../services/center.service';
import { expectDarkContrast } from '../../shared/theme-contrast-testing';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let authService: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;
  let centerService: jasmine.SpyObj<CenterService>;
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', [
      'getSetupStatus',
      'setupFirstAdmin',
      'getLoginStudents',
      'quickLogin',
      'linkLogin'
    ]);
    authService.getSetupStatus.and.returnValue(of({ has_admin: true }));
    authService.setupFirstAdmin.and.returnValue(of(undefined));
    authService.getLoginStudents.and.returnValue(of([]));
    authService.quickLogin.and.returnValue(of(undefined));
    authService.linkLogin.and.returnValue(of(undefined));
    centerService = jasmine.createSpyObj<CenterService>('CenterService', ['search']);
    centerService.search.and.returnValue(of([]));
    queryParams = new BehaviorSubject(convertToParamMap({}));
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
        {
          provide: CenterService,
          useValue: centerService
        },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParams.asObservable() }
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

  it('keeps login labels and course buttons readable in dark mode', () => {
    expectDarkContrast(fixture.nativeElement, ['.subtitle', '.step-title', '.staff-login-link', '.game-btn']);
    component.toggleSetupForm();
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, ['.setup-form label', '.setup-form input', '.setup-submit']);
    component.toggleSetupForm();
    component.currentStep.set('pin');
    component.selectedAlumno.set({ id: 1, nombre: 'Ada', curso: 3 });
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, ['.keypad .key-btn:not(.empty)']);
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
    const staffLinks = fixture.nativeElement.querySelectorAll('.staff-login-link');
    expect(staffLinks[staffLinks.length - 1].textContent)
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

    expect(authService.setupFirstAdmin).not.toHaveBeenCalled();
    expect(component.setupErrorMessage()).toBe('LOGIN.SETUP.ERROR.CENTER_REQUIRED');

    component.selectCenter({
      id: 7,
      official_code: '28000029',
      name: 'SAN BLAS',
      municipality: 'Ajalvir',
      district: null,
      center_type: 'COLEGIO'
    });
    component.submitFirstSetup();

    expect(authService.setupFirstAdmin).toHaveBeenCalledOnceWith(
      'Admin inicial',
      'admin@example.test',
      'Abc123',
      'setup-secret',
      7
    );
    expect(router.navigate).toHaveBeenCalledWith(['/admin/overview']);
  });

  it('sends the selected student and four-digit PIN to quick login', () => {
    component.selectCurso(2);
    component.selectAlumno({ id: 8, nombre: 'Ada', curso: 2, center_id: 7 });
    for (const digit of ['0', '4', '2', '1']) {
      component.pressKey(digit);
    }

    expect(authService.quickLogin).toHaveBeenCalledOnceWith(8, '0421');
  });

  it('opens a personal student link directly at its PIN step', () => {
    authService.getLoginStudents.calls.reset();
    queryParams.next(convertToParamMap({
      center_id: '7',
      student_id: '8',
      access_token: 'personal-token'
    }));

    component.loadSetupStatus();

    expect(authService.getLoginStudents).not.toHaveBeenCalled();
    expect(component.selectedAlumno()?.id).toBe(8);
    expect(component.currentStep()).toBe('pin');
    component.linkPin = '0421';
    component.verifyLink();
    expect(authService.linkLogin).toHaveBeenCalledOnceWith(
      8,
      'personal-token',
      '0421'
    );
  });

  it('shows a clear error when a direct-link PIN is rejected', () => {
    authService.linkLogin.and.returnValue(
      new Observable(observer => observer.error({ status: 401 }))
    );
    queryParams.next(convertToParamMap({
      center_id: '7',
      student_id: '8',
      access_token: 'personal-token'
    }));
    component.loadSetupStatus();
    component.linkPin = '0000';
    component.verifyLink();

    expect(component.errorMessage()).toBe('LOGIN.ERROR.INVALID_LINK');
  });

  it('allows registering another teacher when an admin already exists', () => {
    component.toggleSetupForm();
    fixture.detectChanges();

    expect(component.showSetupForm()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.setup-panel')).not.toBeNull();
  });

  it('debounces center searches before calling the API', fakeAsync(() => {
    component.onCenterSearch('Alc');
    tick(299);
    expect(centerService.search).not.toHaveBeenCalled();

    tick(1);
    expect(centerService.search).toHaveBeenCalledOnceWith('Alc');
  }));
});
