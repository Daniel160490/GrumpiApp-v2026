import { HttpErrorResponse } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { By } from '@angular/platform-browser';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { provideTranslateService } from '@ngx-translate/core';
import { AuthService } from '../../../services/auth.service';
import { CenterService } from '../../../services/center.service';
import { AdminLoginComponent } from './admin-login.component';
import { AdminDashboardComponent } from '../admindasboard/admin-dashboard.component';
import { StudentService } from '../../../services/student.service';
import { routes } from '../../../app.routes';
import { expectDarkContrast } from '../../../shared/theme-contrast-testing';
import { AdminSettingsComponent } from '../admin-settings/admin-settings.component';
import { UpdateService } from '../../../services/update.service';
import { signal } from '@angular/core';

describe('AdminLoginComponent', () => {
  let authService: jasmine.SpyObj<AuthService>;
  let centerService: jasmine.SpyObj<CenterService>;
  let router: jasmine.SpyObj<Router>;

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', ['loginAdmin', 'setupFirstAdmin']);
    authService.loginAdmin.and.returnValue(of(undefined));
    authService.setupFirstAdmin.and.returnValue(of(undefined));
    centerService = jasmine.createSpyObj<CenterService>('CenterService', ['search']);
    centerService.search.and.returnValue(of([]));
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    router.navigate.and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [AdminLoginComponent],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: CenterService, useValue: centerService },
        { provide: Router, useValue: router },
        provideTranslateService()
      ]
    });
  });

  it('shows only teacher login and registration, both readable in dark mode', () => {
    const fixture = TestBed.createComponent(AdminLoginComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.grid-buttons')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('ADMIN_LOGIN.STUDENT_ACCESS');
    expectDarkContrast(fixture.nativeElement, ['.login-card h1', '.form-group label', '.form-group input', '.btn-login']);
    fixture.componentInstance.toggleSetupForm();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.setup-form')).not.toBeNull();
    expectDarkContrast(fixture.nativeElement, ['.setup-form label', '.setup-form input', '.setup-submit']);
  });

  it('sends teacher credentials and enters the panel', () => {
    const component = TestBed.createComponent(AdminLoginComponent).componentInstance;
    component.email = ' teacher@example.test ';
    component.password = 'passphrase';
    component.login();
    expect(authService.loginAdmin).toHaveBeenCalledOnceWith('teacher@example.test', 'passphrase');
    expect(router.navigate).toHaveBeenCalledWith(['/admin/overview']);
  });

  it('validates and registers a teacher with a selected center', () => {
    const component = TestBed.createComponent(AdminLoginComponent).componentInstance;
    component.setupName = ' Teacher ';
    component.setupEmail = 'teacher@example.test';
    component.setupPassword = 'Abc12';
    component.setupPasswordConfirmation = 'Abc12';
    component.setupToken = 'setup-secret';
    component.submitFirstSetup();
    expect(component.setupErrorMessage()).toBe('LOGIN.SETUP.ERROR.PASSWORD_LENGTH');
    component.setupPassword = 'Abc123';
    component.setupPasswordConfirmation = 'Abc123';
    component.submitFirstSetup();
    expect(component.setupErrorMessage()).toBe('LOGIN.SETUP.ERROR.CENTER_REQUIRED');
    component.selectCenter({ id: 7, official_code: '28000029', name: 'SAN BLAS', municipality: 'Ajalvir', district: null, center_type: 'COLEGIO' });
    component.submitFirstSetup();
    expect(authService.setupFirstAdmin).toHaveBeenCalledOnceWith('Teacher', 'teacher@example.test', 'Abc123', 'setup-secret', 7);
    expect(router.navigate).toHaveBeenCalledWith(['/admin/overview']);
    expect(component.setupPassword).toBe('');
  });

  it('reports a duplicate email without sending the teacher to student access', () => {
    const component = TestBed.createComponent(AdminLoginComponent).componentInstance;
    component.setupName = 'Teacher';
    component.setupEmail = 'teacher@example.test';
    component.setupPassword = component.setupPasswordConfirmation = 'Abc123';
    component.setupToken = 'secret';
    component.selectCenter({ id: 7, official_code: '1', name: 'School', municipality: 'Town', district: null, center_type: 'COLEGIO' });
    authService.setupFirstAdmin.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    component.submitFirstSetup();
    expect(component.setupErrorMessage()).toBe('LOGIN.SETUP.ERROR.ALREADY_CREATED');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('allows another school search after an API failure', fakeAsync(() => {
    const fixture = TestBed.createComponent(AdminLoginComponent);
    fixture.detectChanges();
    centerService.search.and.returnValues(throwError(() => new Error('offline')), of([]));
    fixture.componentInstance.onCenterSearch('Alc');
    tick(300);
    expect(fixture.componentInstance.centerSearchError()).toBe('LOGIN.SETUP.ERROR.CENTER_SEARCH');
    fixture.componentInstance.onCenterSearch('Alc');
    tick(300);
    expect(centerService.search).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.centerSearchError()).toBeNull();
  }));
});

describe('Admin entry routing', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideTranslateService(),
        provideRouter(routes),
        { provide: StudentService, useValue: { getAdminStudents: () => of([]) } },
        { provide: UpdateService, useValue: {
          checking: signal(false), available: signal(false), error: signal(false),
          checked: signal(true), notes: signal(null), check: () => Promise.resolve()
        } }
      ]
    });
  });

  it('shows only admin sign in and registration, including after a protected deep link', async () => {
    const harness = await RouterTestingHarness.create();
    const login = await harness.navigateByUrl('/admin', AdminLoginComponent);
    expect(TestBed.inject(Router).url).toBe('/admin');
    expect(harness.routeNativeElement?.querySelector('.grid-buttons')).toBeNull();
    expect(harness.routeNativeElement?.textContent).not.toContain('LOGIN.CHOOSE_COURSE');
    login.toggleSetupForm();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('.setup-form')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('.grid-buttons')).toBeNull();
    await harness.navigateByUrl('/admin/students', AdminLoginComponent);
    expect(TestBed.inject(Router).url).toBe('/admin');
    await harness.navigateByUrl('/admin/settings', AdminLoginComponent);
    expect(TestBed.inject(Router).url).toBe('/admin');
    await harness.navigateByUrl('/admin/login', AdminLoginComponent);
    expect(TestBed.inject(Router).url).toBe('/admin');
  });

  it('does not treat a student session as an administrator session', async () => {
    sessionStorage.setItem('grumpisAuthSession', JSON.stringify({
      accessToken: 'student', expiresAt: Date.now() + 60_000, role: 'student',
      principal: { id: 1, nombre: 'Ada', curso: 1, rol_encargado: false }
    }));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin', AdminLoginComponent);
    expect(TestBed.inject(Router).url).toBe('/admin');
  });

  it('enters the panel after signing in through /admin', async () => {
    const harness = await RouterTestingHarness.create();
    const login = await harness.navigateByUrl('/admin', AdminLoginComponent);
    login.email = 'teacher@example.test';
    login.password = 'password';
    login.login();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('http://localhost:5000/api/auth/login').flush({
      access_token: 'staff', token_type: 'Bearer', expires_in: 3600,
      user: { id: 8, nombre: 'Teacher', email: 'teacher@example.test', rol: 'profesor', center_id: 7 }
    });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/admin/overview');
    expect(harness.fixture.debugElement.query(By.directive(AdminDashboardComponent))).not.toBeNull();
    http.verify();
  });

  for (const role of ['admin', 'profesor']) {
    it(`opens the panel for an active ${role} session and returns to /admin on logout`, async () => {
      sessionStorage.setItem('grumpisAuthSession', JSON.stringify({
        accessToken: 'staff', expiresAt: Date.now() + 60_000, role,
        principal: { id: 8, nombre: 'Teacher', email: 'teacher@example.test', rol: role, center_id: 7 }
      }));
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/admin');
      expect(TestBed.inject(Router).url).toBe('/admin/overview');
      const dashboard = harness.fixture.debugElement.query(By.directive(AdminDashboardComponent));
      expect(dashboard).not.toBeNull();
      await harness.navigateByUrl('/admin/settings');
      expect(TestBed.inject(Router).url).toBe('/admin/settings');
      expect(harness.fixture.debugElement.query(By.directive(AdminSettingsComponent))).not.toBeNull();
      dashboard.componentInstance.logout();
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(TestBed.inject(Router).url).toBe('/admin');
      expect(harness.fixture.debugElement.query(By.directive(AdminLoginComponent))).not.toBeNull();
    });
  }

  it('shows admin sign in for an expired staff session', async () => {
    sessionStorage.setItem('grumpisAuthSession', JSON.stringify({
      accessToken: 'expired', expiresAt: Date.now() - 1, role: 'admin',
      principal: { id: 8, nombre: 'Teacher', email: 'teacher@example.test', rol: 'admin', center_id: 7 }
    }));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin', AdminLoginComponent);
    expect(TestBed.inject(Router).url).toBe('/admin');
  });
});
