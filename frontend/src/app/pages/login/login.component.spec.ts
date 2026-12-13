import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { provideTranslateService, TranslateLoader, TranslateService } from '@ngx-translate/core';
import { LoginComponent } from './login.component';
import { AuthService, LoginStudent } from '../../services/auth.service';
import { expectDarkContrast } from '../../shared/theme-contrast-testing';
import { routes } from '../../app.routes';
import { studentGuard } from '../../core/guard/student.guard';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let authService: jasmine.SpyObj<AuthService>;
  let router: jasmine.SpyObj<Router>;
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let pathParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', ['getLoginStudents', 'quickLogin', 'linkLogin']);
    authService.getLoginStudents.and.returnValue(of([]));
    authService.quickLogin.and.returnValue(of(undefined));
    authService.linkLogin.and.returnValue(of(undefined));
    queryParams = new BehaviorSubject(convertToParamMap({}));
    pathParams = new BehaviorSubject(convertToParamMap({}));
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    router.navigate.and.resolveTo(true);
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { paramMap: pathParams, queryParamMap: queryParams } },
        provideTranslateService({
          loader: { provide: TranslateLoader, useValue: { getTranslation: () => of({
            LOGIN: { SUBTITLE: 'Your classroom adventure starts here', CHOOSE_COURSE: 'Choose your grade', COURSE: 'Grade {{ course }}' }
          }) } }
        })
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    TestBed.inject(TranslateService).use('en').subscribe();
    fixture.detectChanges();
  });

  it('only shows student access on the root and legacy login routes', () => {
    expect(routes.find(route => route.path === '')?.redirectTo).toBe('login');
    expect(routes.find(route => route.path === 'acceso/:token')?.loadComponent).toBeDefined();
    expect(authService.getLoginStudents).toHaveBeenCalledOnceWith(undefined, undefined);
    expect(fixture.nativeElement.querySelectorAll('.grid-buttons button').length).toBe(6);
    expect(fixture.nativeElement.querySelector('.staff-login-link')).toBeNull();
    expect(fixture.nativeElement.querySelector('.setup-form')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('LOGIN.ADD_TEACHER');
    expect(fixture.nativeElement.textContent).not.toContain('LOGIN.STAFF_LINK');
    expectDarkContrast(fixture.nativeElement, ['.subtitle', '.step-title', '.game-btn']);
  });

  it('sends the selected student and four-digit PIN to quick login', () => {
    component.selectCurso(2);
    component.selectAlumno({ id: 8, nombre: 'Ada', curso: 2, center_id: 7 });
    for (const digit of ['0', '4', '2', '1']) component.pressKey(digit);
    expect(authService.quickLogin).toHaveBeenCalledOnceWith(8, '0421');
    expect(router.navigate).toHaveBeenCalledWith(['/menu']);
  });

  it('opens legacy personal links without loading the roster', () => {
    authService.getLoginStudents.calls.reset();
    queryParams.next(convertToParamMap({ center_id: '7', student_id: '8', access_token: 'personal-token' }));
    fixture.detectChanges();
    expect(authService.getLoginStudents).not.toHaveBeenCalled();
    expect(component.currentStep()).toBe('pin');
    expect(fixture.nativeElement.querySelector('.grid-buttons')).toBeNull();
    expect(fixture.nativeElement.querySelector('.staff-login-link')).toBeNull();
    component.linkPin = '0421';
    component.verifyLink();
    expect(authService.linkLogin).toHaveBeenCalledOnceWith(8, 'personal-token', '0421');
  });

  it('opens new personal links at the PIN and reports rejected credentials', () => {
    authService.getLoginStudents.calls.reset();
    pathParams.next(convertToParamMap({ token: 'personal-token' }));
    queryParams.next(convertToParamMap({ student_id: '8' }));
    authService.linkLogin.and.returnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    component.linkPin = '0000';
    component.verifyLink();
    expect(authService.getLoginStudents).not.toHaveBeenCalled();
    expect(authService.linkLogin).toHaveBeenCalledOnceWith(8, 'personal-token', '0000');
    expect(component.errorMessage()).toBe('LOGIN.ERROR.INVALID_LINK');
    expect(component.linkPin).toBe('');
    expect(component.isAuthenticating()).toBeFalse();
  });

  it('rejects incomplete links without showing or fetching the student directory', () => {
    authService.getLoginStudents.calls.reset();
    pathParams.next(convertToParamMap({ token: 'personal-token' }));
    fixture.detectChanges();
    expect(component.errorMessage()).toBe('LOGIN.ERROR.INVALID_LINK');
    expect(fixture.nativeElement.querySelector('.grid-buttons')).toBeNull();
    expect(authService.getLoginStudents).not.toHaveBeenCalled();
    component.cargarAlumnos();
    expect(authService.getLoginStudents).not.toHaveBeenCalled();
  });

  it('ignores a pending roster response when the route changes to a personal link', () => {
    const pending = new Subject<LoginStudent[]>();
    authService.getLoginStudents.and.returnValue(pending);
    component.cargarAlumnos();
    pathParams.next(convertToParamMap({ token: 'personal-token' }));
    queryParams.next(convertToParamMap({ student_id: '8' }));
    pending.next([{ id: 1, nombre: 'Other', curso: 2 }]);
    expect(component.students()).toEqual([]);
    expect(component.currentStep()).toBe('pin');
  });
});

@Component({ standalone: true, template: 'Student menu' })
class TestStudentMenuComponent {}

describe('Personal student access routing', () => {
  it('authenticates, enters the protected menu, and returns to the personal PIN after logout', async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideTranslateService(),
        provideRouter([
          { path: 'login', component: LoginComponent },
          { path: 'acceso/:token', component: LoginComponent },
          { path: 'menu', component: TestStudentMenuComponent, canActivate: [studentGuard] }
        ])
      ]
    });
    const harness = await RouterTestingHarness.create();
    const login = await harness.navigateByUrl('/acceso/personal-token?student_id=8&center_id=7', LoginComponent);
    const http = TestBed.inject(HttpTestingController);
    login.linkPin = '0421';
    login.verifyLink();
    const request = http.expectOne('http://localhost:5000/api/auth/students/link-login');
    expect(request.request.body).toEqual({ student_id: 8, access_token: 'personal-token', pin: '0421' });
    request.flush({
      access_token: 'session-token', token_type: 'Bearer', expires_in: 3600,
      student: { id: 8, nombre: 'Ada', curso: 2, rol_encargado: false, center_id: 7 }
    });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/menu');
    const destination = TestBed.inject(AuthService).logout();
    const reopened = await harness.navigateByUrl(destination, LoginComponent);
    expect(reopened.currentStep()).toBe('pin');
    expect(reopened.selectedAlumno()?.id).toBe(8);
    expect(reopened.personalAccessToken()).toBe('personal-token');
    http.verify();
  });
});
