import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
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
        rol: 'profesor'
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
      'setup-secret'
    ).subscribe();
    const setupRequest = http.expectOne('http://localhost:5000/api/auth/setup-admin');
    expect(setupRequest.request.method).toBe('POST');
    expect(setupRequest.request.headers.get('X-Admin-Setup-Token')).toBe('setup-secret');
    expect(setupRequest.request.body).toEqual({
      nombre: 'Admin inicial',
      email: 'first@example.test',
      password: 'AFirstSetupPassword123!',
      rol: 'admin'
    });
    setupRequest.flush({
      access_token: 'setup-admin-token',
      token_type: 'Bearer',
      expires_in: 3600,
      user: {
        id: 1,
        nombre: 'Admin inicial',
        email: 'first@example.test',
        rol: 'admin'
      }
    });

    expect(service.getAccessToken()).toBe('setup-admin-token');
    expect(service.hasStaffSession()).toBeTrue();
  });

  it('loads the public student roster and creates a student session with the PIN', () => {
    service.getLoginStudents(2).subscribe(students => {
      expect(students).toEqual([{ id: 4, nombre: 'Ada', curso: 2 }]);
    });
    const rosterRequest = http.expectOne(request =>
      request.url === 'http://localhost:5000/api/auth/students'
      && request.params.get('curso') === '2'
    );
    expect(rosterRequest.request.method).toBe('GET');
    rosterRequest.flush({ students: [{ id: 4, nombre: 'Ada', curso: 2 }] });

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
        rol_encargado: false
      }
    });

    expect(service.getAccessToken()).toBe('student-token');
    expect(service.getStudentId()).toBe(4);
    expect(service.hasStudentSession()).toBeTrue();
    expect(service.hasStaffSession()).toBeFalse();
  });
});
