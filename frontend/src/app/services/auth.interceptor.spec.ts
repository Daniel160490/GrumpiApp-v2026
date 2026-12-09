import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { authInterceptor } from './auth.interceptor';
import { StudentService } from './student.service';

describe('authInterceptor', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.setItem('grumpisAuthSession', JSON.stringify({
      accessToken: 'active-token',
      expiresAt: Date.now() + 60_000,
      role: 'admin',
      principal: { id: 1, nombre: 'Admin', email: 'admin@example.test', rol: 'admin' }
    }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting()
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('adds the bearer token to API calls', () => {
    TestBed.inject(StudentService).getAdminStudents().subscribe();
    const request = http.expectOne('http://localhost:5000/api/admin/students');
    expect(request.request.headers.get('Authorization')).toBe('Bearer active-token');
    request.flush({ students: [] });
  });
});
