import { Component, computed, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { AuthService, LoginStudent } from '../../services/auth.service';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';

interface Curso {
  id: number;
  name: string;
}

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, ImageFallbackDirective],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent implements OnInit {
  readonly currentStep = signal<'curso' | 'alumno' | 'pin'>('curso');
  readonly selectedCurso = signal<number | null>(null);
  readonly selectedAlumno = signal<LoginStudent | null>(null);
  readonly pinCode = signal('');
  readonly students = signal<LoginStudent[]>([]);
  readonly isLoading = signal(false);
  readonly isAuthenticating = signal(false);
  readonly setupHasAdmin = signal<boolean | null>(null);
  readonly isCheckingSetup = signal(false);
  readonly isSubmittingSetup = signal(false);
  readonly setupErrorMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  setupName = '';
  setupEmail = '';
  setupPassword = '';
  setupPasswordConfirmation = '';
  setupToken = '';
  readonly cursos: Curso[] = Array.from({ length: 6 }, (_, index) => {
    const curso = index + 1;
    return { id: curso, name: `${curso}º de Primaria` };
  });
  readonly filteredAlumnos = computed(() => {
    const curso = this.selectedCurso();
    return curso === null ? [] : this.students().filter(student => student.curso === curso);
  });

  constructor(
    private readonly router: Router,
    private readonly authService: AuthService
  ) {}

  ngOnInit(): void {
    this.loadSetupStatus();
  }

  loadSetupStatus(): void {
    this.isCheckingSetup.set(true);
    this.setupErrorMessage.set(null);
    this.errorMessage.set(null);
    this.setupHasAdmin.set(null);
    this.authService.getSetupStatus().subscribe({
      next: status => {
        if (typeof status?.has_admin !== 'boolean') {
          this.setupErrorMessage.set('LOGIN.SETUP.ERROR.STATUS');
          this.isCheckingSetup.set(false);
          return;
        }
        this.setupHasAdmin.set(status.has_admin);
        this.isCheckingSetup.set(false);
        if (status.has_admin) {
          this.cargarAlumnos();
        } else {
          this.students.set([]);
          this.isLoading.set(false);
        }
      },
      error: error => {
        this.setupErrorMessage.set(this.getErrorMessage(
          error,
          'LOGIN.SETUP.ERROR.STATUS'
        ));
        this.isCheckingSetup.set(false);
      }
    });
  }

  cargarAlumnos(): void {
    if (this.setupHasAdmin() !== true) {
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.authService.getLoginStudents().subscribe({
      next: students => {
        this.students.set(students);
        this.isLoading.set(false);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(
          error,
          'LOGIN.ERROR.LOAD_STUDENTS'
        ));
        this.isLoading.set(false);
      }
    });
  }

  selectCurso(cursoId: number): void {
    this.errorMessage.set(null);
    this.selectedCurso.set(cursoId);
    this.currentStep.set('alumno');
  }

  selectAlumno(alumno: LoginStudent): void {
    this.errorMessage.set(null);
    this.selectedAlumno.set(alumno);
    this.currentStep.set('pin');
  }

  pressKey(num: string): void {
    if (this.isAuthenticating() || this.pinCode().length >= 4) {
      return;
    }

    if (/^[0-9]$/.test(num)) {
      this.pinCode.update(value => value + num);
    }

    if (this.pinCode().length === 4) {
      this.verifyPin();
    }
  }

  deleteKey(): void {
    if (this.isAuthenticating()) {
      return;
    }
    this.pinCode.update(value => value.slice(0, -1));
  }

  verifyPin(): void {
    const alumno = this.selectedAlumno();
    if (!alumno || !/^[0-9]{4}$/.test(this.pinCode()) || this.isAuthenticating()) {
      return;
    }

    this.isAuthenticating.set(true);
    this.errorMessage.set(null);
    this.authService.quickLogin(alumno.id, this.pinCode()).subscribe({
      next: () => {
        this.pinCode.set('');
        this.router.navigate(['/menu']);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(
          error,
          'LOGIN.ERROR.INVALID_PIN'
        ));
        this.pinCode.set('');
        this.isAuthenticating.set(false);
      }
    });
  }

  goBack(): void {
    this.errorMessage.set(null);
    if (this.currentStep() === 'pin') {
      this.pinCode.set('');
      this.currentStep.set('alumno');
    } else if (this.currentStep() === 'alumno') {
      this.selectedCurso.set(null);
      this.currentStep.set('curso');
    }
  }

  goToAdminLogin(): void {
    this.router.navigate(['/admin/login']);
  }

  submitFirstSetup(): void {
    const nombre = this.setupName.trim();
    const email = this.setupEmail.trim();
    if (!nombre || nombre.length > 100) {
      this.setupErrorMessage.set('LOGIN.SETUP.ERROR.NAME');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
      this.setupErrorMessage.set('LOGIN.SETUP.ERROR.EMAIL');
      return;
    }
    if (this.setupPassword.length < 6 || this.setupPassword.length > 1024) {
      this.setupErrorMessage.set('LOGIN.SETUP.ERROR.PASSWORD_LENGTH');
      return;
    }
    if (this.setupPassword !== this.setupPasswordConfirmation) {
      this.setupErrorMessage.set('LOGIN.SETUP.ERROR.PASSWORD_MISMATCH');
      return;
    }
    if (!this.setupToken.trim()) {
      this.setupErrorMessage.set('LOGIN.SETUP.ERROR.TOKEN_REQUIRED');
      return;
    }
    if (this.isSubmittingSetup()) {
      return;
    }

    this.isSubmittingSetup.set(true);
    this.setupErrorMessage.set(null);
    this.authService.setupFirstAdmin(
      nombre,
      email,
      this.setupPassword,
      this.setupToken.trim()
    ).subscribe({
      next: () => {
        this.setupToken = '';
        this.setupPassword = '';
        this.setupPasswordConfirmation = '';
        this.router.navigate(['/admin/overview']);
      },
      error: error => {
        this.setupErrorMessage.set(this.getSetupErrorMessage(error));
        this.isSubmittingSetup.set(false);
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.setupHasAdmin.set(true);
          this.cargarAlumnos();
          this.errorMessage.set('LOGIN.SETUP.ERROR.ALREADY_CREATED');
        }
      }
    });
  }

  private getSetupErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) {
        return 'LOGIN.SETUP.ERROR.INVALID_DATA';
      }
      if (error.status === 403) {
        return 'LOGIN.SETUP.ERROR.INVALID_TOKEN';
      }
      if (error.status === 409) {
        return 'LOGIN.SETUP.ERROR.ALREADY_CREATED';
      }
      if (error.status === 429) {
        return 'LOGIN.SETUP.ERROR.RATE_LIMIT';
      }
      if (error.status === 503) {
        return 'LOGIN.SETUP.ERROR.DISABLED';
      }
      if (error.status === 0) {
        return 'LOGIN.ERROR.CONNECTION';
      }
    }
    return 'LOGIN.SETUP.ERROR.GENERIC';
  }

  private getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) {
        return fallback === 'LOGIN.ERROR.INVALID_PIN'
          ? fallback
          : 'LOGIN.ERROR.LOAD_STUDENTS';
      }
      if (error.status === 429) {
        return 'LOGIN.ERROR.RATE_LIMIT';
      }
      if (error.status === 0) {
        return 'LOGIN.ERROR.CONNECTION';
      }
    }
    return fallback;
  }
}
