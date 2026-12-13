import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { computed, Injectable, signal } from '@angular/core';
import { map, Observable, tap } from 'rxjs';
import { API_BASE_URL } from './api-config';

export type AuthRole = 'profesor' | 'admin' | 'student';

export interface AdminUser {
  id: number;
  nombre: string;
  email: string;
  rol: 'profesor' | 'admin';
  center_id: number | null;
}

export interface LoginStudent {
  id: number;
  nombre: string;
  curso: number;
  center_id?: number | null;
}

export interface SetupStatus {
  has_admin: boolean;
}

interface StudentPrincipal extends LoginStudent {
  rol_encargado: boolean;
}

interface AuthResponse<T> {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  user?: T;
  student?: T;
}

interface AuthSession {
  accessToken: string;
  expiresAt: number;
  role: AuthRole;
  principal: AdminUser | StudentPrincipal;
  personalAccessToken?: string;
}

const SESSION_STORAGE_KEY = 'grumpisAuthSession';
const EXPIRED_STUDENT_LINK_KEY = 'grumpisExpiredStudentLink';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly currentSession = signal<AuthSession | null>(this.restoreSession());
  readonly staffSessionKey = computed(() => {
    const session = this.currentSession();
    if (
      !session
      || (session.role !== 'profesor' && session.role !== 'admin')
    ) {
      return null;
    }
    return `${session.role}:${session.principal.id}:${session.principal.center_id ?? ''}:${session.expiresAt}`;
  });
  readonly studentSessionKey = computed(() => {
    const session = this.currentSession();
    return session?.role === 'student' ? session.accessToken : null;
  });
  private readonly endpoint = `${API_BASE_URL}/auth`;

  constructor(private readonly http: HttpClient) {}

  loginAdmin(email: string, password: string): Observable<void> {
    return this.http.post<AuthResponse<AdminUser>>(`${this.endpoint}/login`, {
      email,
      password
    }).pipe(
      tap(response => {
        if (!response.user) {
          throw new Error('La respuesta de autenticación no contiene el usuario.');
        }
        this.saveSession(response, response.user.rol, response.user);
      }),
      map(() => undefined)
    );
  }

  getSetupStatus(): Observable<SetupStatus> {
    return this.http.get<SetupStatus>(`${this.endpoint}/setup-status`);
  }

  setupFirstAdmin(
    nombre: string,
    email: string,
    password: string,
    setupToken: string,
    centerId: number
  ): Observable<void> {
    const headers = new HttpHeaders({
      'X-Admin-Setup-Token': setupToken
    });
    return this.http.post<AuthResponse<AdminUser>>(
      `${this.endpoint}/setup-admin`,
      { nombre, email, password, rol: 'admin', center_id: centerId },
      { headers }
    ).pipe(
      tap(response => {
        if (!response.user) {
          throw new Error('La respuesta de configuración no contiene el usuario.');
        }
        this.saveSession(response, response.user.rol, response.user);
      }),
      map(() => undefined)
    );
  }

  linkLogin(
    studentId: number,
    accessToken: string,
    pin: string
  ): Observable<void> {
    return this.http.post<AuthResponse<StudentPrincipal>>(
      `${this.endpoint}/students/link-login`,
      {
        student_id: studentId,
        access_token: accessToken,
        pin
      }
    ).pipe(
      tap(response => {
        if (!response.student) {
          throw new Error('La respuesta de acceso no contiene el alumno.');
        }
        if (response.student.id !== studentId) {
          throw new Error('La respuesta de acceso no corresponde al alumno.');
        }
        this.saveSession(response, 'student', response.student, accessToken);
      }),
      map(() => undefined)
    );
  }

  getLoginStudents(curso?: number, centerId?: number): Observable<LoginStudent[]> {
    let params = new HttpParams();
    if (curso !== undefined) {
      params = params.set('curso', curso);
    }
    if (centerId !== undefined) {
      params = params.set('center_id', centerId);
    }

    return this.http.get<{ students: LoginStudent[] }>(
      `${this.endpoint}/students`,
      { params }
    ).pipe(map(response => response.students));
  }

  quickLogin(studentId: number, pin: string): Observable<void> {
    return this.http.post<AuthResponse<StudentPrincipal>>(
      `${this.endpoint}/students/quick-login`,
      { student_id: studentId, pin }
    ).pipe(
      tap(response => {
        if (!response.student) {
          throw new Error('La respuesta de autenticación no contiene el alumno.');
        }
        this.saveSession(response, 'student', response.student);
      }),
      map(() => undefined)
    );
  }

  getAccessToken(): string | null {
    return this.getValidSession()?.accessToken ?? null;
  }

  getStudentId(): number | null {
    const session = this.getValidSession();
    return session?.role === 'student' ? session.principal.id : null;
  }

  getStaffCenterId(): number | null {
    const session = this.getValidSession();
    if (
      !session
      || (session.role !== 'profesor' && session.role !== 'admin')
      || !('email' in session.principal)
    ) {
      return null;
    }
    const centerId = session.principal.center_id;
    return Number.isInteger(centerId)
      && centerId !== null
      && centerId > 0
      ? centerId
      : null;
  }

  hasStaffSession(): boolean {
    const role = this.getValidSession()?.role;
    return role === 'profesor' || role === 'admin';
  }

  hasStudentSession(): boolean {
    return this.getValidSession()?.role === 'student';
  }

  getStaffName(): string | null {
    const session = this.getValidSession();
    if (
      !session
      || (session.role !== 'profesor' && session.role !== 'admin')
      || !('email' in session.principal)
    ) {
      return null;
    }
    return session.principal.nombre;
  }

  logout(): string {
    const session = this.currentSession();
    const destination = session?.role === 'profesor' || session?.role === 'admin'
      ? '/admin'
      : this.getStudentLoginUrl();
    sessionStorage.removeItem(EXPIRED_STUDENT_LINK_KEY);
    this.clearSession();
    return destination;
  }

  getStudentLoginUrl(): string {
    const session = this.currentSession();
    if (session?.role === 'student') {
      return this.personalLoginUrl(session) ?? '/login';
    }
    if (session) return '/login';
    const expiredLink = sessionStorage.getItem(EXPIRED_STUDENT_LINK_KEY);
    return expiredLink?.startsWith('/acceso/') ? expiredLink : '/login';
  }

  private personalLoginUrl(session: AuthSession): string | null {
    if (session.role !== 'student' || !session.personalAccessToken) return null;
    const params = new URLSearchParams({ student_id: String(session.principal.id) });
    const centerId = session.principal.center_id;
    if (typeof centerId === 'number' && Number.isSafeInteger(centerId) && centerId > 0) {
      params.set('center_id', String(centerId));
    }
    return `/acceso/${encodeURIComponent(session.personalAccessToken)}?${params.toString()}`;
  }

  private clearSession(): void {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    sessionStorage.removeItem('studentId');
    sessionStorage.removeItem('isAdmin');
    localStorage.removeItem('studentId');
    localStorage.removeItem('isAdmin');
    this.currentSession.set(null);
  }

  private saveSession<T extends AdminUser | StudentPrincipal>(
    response: AuthResponse<T>,
    role: AuthRole,
    principal: T,
    personalAccessToken?: string
  ): void {
    if (
      typeof response.access_token !== 'string'
      || !response.access_token
      || !Number.isInteger(response.expires_in)
      || response.expires_in <= 0
      || response.token_type !== 'Bearer'
    ) {
      throw new Error('La respuesta de autenticación no es válida.');
    }

    const session: AuthSession = {
      accessToken: response.access_token,
      expiresAt: Date.now() + response.expires_in * 1000,
      role,
      principal,
      ...(personalAccessToken ? { personalAccessToken } : {})
    };
    const previousSession = this.currentSession();
    const previousStaffKey = previousSession
      && (previousSession.role === 'profesor' || previousSession.role === 'admin')
      ? `${previousSession.role}:${previousSession.principal.id}:${('center_id' in previousSession.principal ? previousSession.principal.center_id : '')}:${previousSession.expiresAt}`
      : null;
    const nextStaffKey = role === 'profesor' || role === 'admin'
      ? `${role}:${principal.id}:${('center_id' in principal ? principal.center_id : '')}:${session.expiresAt}`
      : null;
    if (previousStaffKey !== nextStaffKey) {
      sessionStorage.removeItem('studentId');
      sessionStorage.removeItem('isAdmin');
      localStorage.removeItem('studentId');
      localStorage.removeItem('isAdmin');
    }
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    sessionStorage.removeItem(EXPIRED_STUDENT_LINK_KEY);
    this.currentSession.set(session);
  }

  private getValidSession(): AuthSession | null {
    const session = this.currentSession();
    if (session && session.expiresAt > Date.now()) {
      return session;
    }
    if (session) {
      const personalUrl = this.personalLoginUrl(session);
      if (personalUrl) sessionStorage.setItem(EXPIRED_STUDENT_LINK_KEY, personalUrl);
      this.clearSession();
    }
    return null;
  }

  private restoreSession(): AuthSession | null {
    const stored = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!stored) {
      return null;
    }

    try {
      const session: unknown = JSON.parse(stored);
      if (isAuthSession(session)) {
        if (session.expiresAt > Date.now()) return session;
        const personalUrl = this.personalLoginUrl(session);
        if (personalUrl) sessionStorage.setItem(EXPIRED_STUDENT_LINK_KEY, personalUrl);
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }
    }

    function isAuthSession(value: unknown): value is AuthSession {
      if (!value || typeof value !== 'object') {
        return false;
      }
      const session = value as Record<string, unknown>;
      const principal = session['principal'];
      if (!principal || typeof principal !== 'object') {
        return false;
      }
      const principalId = (principal as Record<string, unknown>)['id'];
      const accessToken = session['accessToken'];
      const expiresAt = session['expiresAt'];
      const role = session['role'];
      const personalAccessToken = session['personalAccessToken'];
      return (
        typeof accessToken === 'string'
        && accessToken.length > 0
        && typeof expiresAt === 'number'
        && Number.isFinite(expiresAt)
        && (role === 'profesor' || role === 'admin' || role === 'student')
        && typeof principalId === 'number'
        && Number.isInteger(principalId)
        && principalId > 0
        && (personalAccessToken === undefined
          || (role === 'student' && typeof personalAccessToken === 'string' && personalAccessToken.length > 0))
      );
    }

    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    return null;
  }
}
