import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    service.logout();
  });

  it('authenticates staff and stores the expiring bearer session', () => {
    service.loginAdmin('teacher@example.test', 'passphrase').subscribe();

    const request = http.expectOne('http://localhost:5000/api/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      email: 'teacher@example.test',
      password: 'passphrase'
    });
    request.flush({
      access_token: 'staff-token',
      token_type: 'Bearer',
      expires_in: 3600,
      user: {
        id: 8,
        nombre: 'Docente',
        email: 'teacher@example.test',
        rol: 'profesor',
        center_id: 7
      }
    });

    expect(service.getAccessToken()).toBe('staff-token');
    expect(service.hasStaffSession()).toBeTrue();
    expect(service.hasStudentSession()).toBeFalse();
  });

  it('checks setup status and authenticates the first admin with the setup header', () => {
    service.getSetupStatus().subscribe(status => expect(status).toEqual({ has_admin: false }));
    const statusRequest = http.expectOne('http://localhost:5000/api/auth/setup-status');
    expect(statusRequest.request.method).toBe('GET');
    statusRequest.flush({ has_admin: false });

    service.setupFirstAdmin(
      'Admin inicial',
      'first@example.test',
      'AFirstSetupPassword123!',
      'setup-secret',
      7
    ).subscribe();
    const setupRequest = http.expectOne('http://localhost:5000/api/auth/setup-admin');
    expect(setupRequest.request.method).toBe('POST');
    expect(setupRequest.request.headers.get('X-Admin-Setup-Token')).toBe('setup-secret');
    expect(setupRequest.request.body).toEqual({
      nombre: 'Admin inicial',
      email: 'first@example.test',
      password: 'AFirstSetupPassword123!',
      rol: 'admin',
      center_id: 7
    });
    setupRequest.flush({
      access_token: 'setup-admin-token',
      token_type: 'Bearer',
      expires_in: 3600,
      user: {
        id: 1,
        nombre: 'Admin inicial',
        email: 'first@example.test',
        rol: 'admin',
        center_id: 7
      }
    });

    expect(service.getAccessToken()).toBe('setup-admin-token');
    expect(service.hasStaffSession()).toBeTrue();
  });

  it('loads the public student roster and creates a student session with the PIN', () => {
    service.getLoginStudents(2, 7).subscribe(students => {
      expect(students).toEqual([{ id: 4, nombre: 'Ada', curso: 2, center_id: 7 }]);
    });
    const rosterRequest = http.expectOne(request =>
      request.url === 'http://localhost:5000/api/auth/students'
      && request.params.get('curso') === '2'
      && request.params.get('center_id') === '7'
    );
    expect(rosterRequest.request.method).toBe('GET');
    rosterRequest.flush({ students: [{ id: 4, nombre: 'Ada', curso: 2, center_id: 7 }] });

    service.quickLogin(4, '0421').subscribe();
    const loginRequest = http.expectOne(
      'http://localhost:5000/api/auth/students/quick-login'
    );
    expect(loginRequest.request.body).toEqual({ student_id: 4, pin: '0421' });
    loginRequest.flush({
      access_token: 'student-token',
      token_type: 'Bearer',
      expires_in: 3600,
      student: {
        id: 4,
        nombre: 'Ada',
        curso: 2,
        rol_encargado: false,
        center_id: 7
      }
    });

    expect(service.getAccessToken()).toBe('student-token');
    expect(service.getStudentId()).toBe(4);
    expect(service.hasStudentSession()).toBeTrue();
    expect(service.hasStaffSession()).toBeFalse();
  });

  it('authenticates a personal student link with its token and code', () => {
    service.linkLogin(4, 'personal-token', '0421').subscribe();

    const request = http.expectOne(
      'http://localhost:5000/api/auth/students/link-login'
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      student_id: 4,
      access_token: 'personal-token',
      pin: '0421'
    });
    request.flush({
      access_token: 'student-session-token',
      token_type: 'Bearer',
      expires_in: 3600,
      student: {
        id: 4,
        nombre: 'Ada',
        curso: 2,
        rol_encargado: false,
        center_id: 7
      }
    });

    expect(service.getStudentId()).toBe(4);
    expect(service.hasStudentSession()).toBeTrue();
    expect(sessionStorage.getItem('grumpisAuthSession')).not.toContain('0421');
    const restored = new AuthService(TestBed.inject(HttpClient));
    expect(restored.logout()).toBe('/acceso/personal-token?student_id=4&center_id=7');
    expect(sessionStorage.getItem('grumpisAuthSession')).toBeNull();
  });

  it('does not reuse a personal link after another student or a teacher signs in', () => {
    const student = { id: 4, nombre: 'Ada', curso: 2, rol_encargado: false, center_id: 7 };
    service.linkLogin(4, 'personal-token', '0421').subscribe();
    http.expectOne('http://localhost:5000/api/auth/students/link-login').flush({
      access_token: 'student-session', token_type: 'Bearer', expires_in: 3600, student
    });
    service.quickLogin(5, '1234').subscribe();
    http.expectOne('http://localhost:5000/api/auth/students/quick-login').flush({
      access_token: 'other-student-session', token_type: 'Bearer', expires_in: 3600,
      student: { ...student, id: 5 }
    });
    expect(service.logout()).toBe('/login');

    service.linkLogin(4, 'personal-token', '0421').subscribe();
    http.expectOne('http://localhost:5000/api/auth/students/link-login').flush({
      access_token: 'student-session', token_type: 'Bearer', expires_in: 3600, student
    });
    service.loginAdmin('teacher@example.test', 'password').subscribe();
    http.expectOne('http://localhost:5000/api/auth/login').flush({
      access_token: 'staff-token', token_type: 'Bearer', expires_in: 3600,
      user: { id: 8, nombre: 'Teacher', email: 'teacher@example.test', rol: 'profesor', center_id: 7 }
    });
    expect(service.logout()).toBe('/admin');
  });

  it('retains the personal access after a session expires, without retaining its bearer token', () => {
    const now = spyOn(Date, 'now').and.returnValue(1_000_000);
    service.linkLogin(4, 'personal-token', '0421').subscribe();
    http.expectOne('http://localhost:5000/api/auth/students/link-login').flush({
      access_token: 'student-session', token_type: 'Bearer', expires_in: 1,
      student: { id: 4, nombre: 'Ada', curso: 2, rol_encargado: false, center_id: 7 }
    });
    now.and.returnValue(1_002_000);
    expect(service.hasStudentSession()).toBeFalse();
    expect(sessionStorage.getItem('grumpisAuthSession')).toBeNull();
    const restored = new AuthService(TestBed.inject(HttpClient));
    expect(restored.getStudentLoginUrl()).toBe('/acceso/personal-token?student_id=4&center_id=7');
    expect(restored.logout()).toBe('/acceso/personal-token?student_id=4&center_id=7');
    expect(restored.getStudentLoginUrl()).toBe('/login');
  });

  it('retains personal access when an expired session is first restored', () => {
    sessionStorage.setItem('grumpisAuthSession', JSON.stringify({
      accessToken: 'expired', expiresAt: Date.now() - 1, role: 'student',
      principal: { id: 4, center_id: 7 }, personalAccessToken: 'personal-token'
    }));
    const restored = new AuthService(TestBed.inject(HttpClient));
    expect(restored.hasStudentSession()).toBeFalse();
    expect(restored.getStudentLoginUrl()).toBe('/acceso/personal-token?student_id=4&center_id=7');
    expect(sessionStorage.getItem('grumpisAuthSession')).toBeNull();
  });

  it('changes the staff session key and clears previous session state', () => {
    service.loginAdmin('first@example.test', 'password').subscribe();
    const first = http.expectOne('http://localhost:5000/api/auth/login');
    first.flush({
      access_token: 'first-token',
      token_type: 'Bearer',
      expires_in: 3600,
      user: {
        id: 8,
        nombre: 'Primero',
        email: 'first@example.test',
        rol: 'profesor',
        center_id: 7
      }
    });
    const firstKey = service.staffSessionKey();
    sessionStorage.setItem('studentId', '99');
    sessionStorage.setItem('isAdmin', 'true');

    service.loginAdmin('second@example.test', 'password').subscribe();
    const second = http.expectOne('http://localhost:5000/api/auth/login');
    second.flush({
      access_token: 'second-token',
      token_type: 'Bearer',
      expires_in: 3600,
      user: {
        id: 9,
        nombre: 'Segundo',
        email: 'second@example.test',
        rol: 'profesor',
        center_id: 7
      }
    });

    expect(service.staffSessionKey()).not.toBe(firstKey);
    expect(sessionStorage.getItem('studentId')).toBeNull();
    expect(sessionStorage.getItem('isAdmin')).toBeNull();
  });
});
