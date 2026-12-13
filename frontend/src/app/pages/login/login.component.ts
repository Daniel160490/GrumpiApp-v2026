import { Component, computed, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { combineLatest, Subscription } from 'rxjs';
import { AuthService, LoginStudent } from '../../services/auth.service';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';
import { FeedbackModalComponent } from '../../shared/feedback-modal.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, ImageFallbackDirective, FeedbackModalComponent],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent implements OnInit, OnDestroy {
  readonly currentStep = signal<'curso' | 'alumno' | 'pin'>('curso');
  readonly selectedCurso = signal<number | null>(null);
  readonly selectedAlumno = signal<LoginStudent | null>(null);
  readonly pinCode = signal('');
  readonly students = signal<LoginStudent[]>([]);
  readonly isLoading = signal(false);
  readonly isAuthenticating = signal(false);
  readonly centerId = signal<number | null>(null);
  readonly personalAccessToken = signal<string | null>(null);
  readonly invalidLink = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly cursos = Array.from({ length: 6 }, (_, index) => ({ id: index + 1 }));
  readonly filteredAlumnos = computed(() => {
    const curso = this.selectedCurso();
    const centerId = this.centerId();
    return curso === null ? [] : this.students().filter(student =>
      student.curso === curso && (centerId === null || student.center_id == null || student.center_id === centerId)
    );
  });
  linkPin = '';
  private routeSubscription?: Subscription;
  private studentsSubscription?: Subscription;

  constructor(
    private readonly router: Router,
    private readonly authService: AuthService,
    private readonly route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.routeSubscription = combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(([path, query]) => {
      this.studentsSubscription?.unsubscribe();
      this.students.set([]);
      this.isLoading.set(false);
      this.errorMessage.set(null);
      this.selectedAlumno.set(null);
      this.selectedCurso.set(null);
      this.pinCode.set('');
      this.linkPin = '';
      const rawCenterId = Number(query.get('center_id'));
      const rawStudentId = Number(query.get('student_id'));
      const token = path.get('token') || query.get('access_token');
      const hasLink = path.has('token') || query.has('access_token') || query.has('student_id');
      this.centerId.set(Number.isSafeInteger(rawCenterId) && rawCenterId > 0 ? rawCenterId : null);
      const validLink = !!token && Number.isSafeInteger(rawStudentId) && rawStudentId > 0;
      this.invalidLink.set(hasLink && !validLink);
      this.personalAccessToken.set(validLink ? token : null);
      if (validLink) {
        this.selectedAlumno.set({ id: rawStudentId, nombre: '', curso: 0, center_id: this.centerId() });
        this.currentStep.set('pin');
      } else {
        this.currentStep.set('curso');
        if (hasLink) this.errorMessage.set('LOGIN.ERROR.INVALID_LINK');
        else this.cargarAlumnos();
      }
    });
  }

  ngOnDestroy(): void {
    this.routeSubscription?.unsubscribe();
    this.studentsSubscription?.unsubscribe();
  }

  cargarAlumnos(): void {
    if (this.personalAccessToken() !== null || this.invalidLink()) return;
    this.studentsSubscription?.unsubscribe();
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.studentsSubscription = this.authService.getLoginStudents(undefined, this.centerId() ?? undefined).subscribe({
      next: students => {
        this.students.set(students);
        this.isLoading.set(false);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(error, 'LOGIN.ERROR.LOAD_STUDENTS'));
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
    if (this.isAuthenticating() || this.pinCode().length >= 4) return;
    if (/^[0-9]$/.test(num)) this.pinCode.update(value => value + num);
    if (this.pinCode().length === 4) this.verifyPin();
  }

  deleteKey(): void {
    if (!this.isAuthenticating()) this.pinCode.update(value => value.slice(0, -1));
  }

  verifyPin(): void {
    const alumno = this.selectedAlumno();
    const token = this.personalAccessToken();
    if (token !== null) {
      this.verifyLink();
      return;
    }
    if (!alumno || !/^[0-9]{4}$/.test(this.pinCode()) || this.isAuthenticating()) return;
    this.authenticate(alumno);
  }

  verifyLink(): void {
    const alumno = this.selectedAlumno();
    const token = this.personalAccessToken();
    if (!alumno || token === null || !this.isValidLinkPin() || this.isAuthenticating()) {
      this.errorMessage.set('LOGIN.ERROR.LINK_PIN_REQUIRED');
      return;
    }
    this.authenticate(alumno, token);
  }

  isValidLinkPin(): boolean {
    return /^[0-9]{4}$/.test(this.linkPin);
  }

  private authenticate(alumno: LoginStudent, token?: string): void {
    this.isAuthenticating.set(true);
    this.errorMessage.set(null);
    const login = token === undefined
      ? this.authService.quickLogin(alumno.id, this.pinCode())
      : this.authService.linkLogin(alumno.id, token, this.linkPin);
    login.subscribe({
      next: () => {
        this.pinCode.set('');
        this.linkPin = '';
        this.router.navigate(['/menu']);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(error, token ? 'LOGIN.ERROR.INVALID_LINK' : 'LOGIN.ERROR.INVALID_PIN'));
        this.pinCode.set('');
        this.linkPin = '';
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

  private getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 429) return 'LOGIN.ERROR.RATE_LIMIT';
      if (error.status === 0) return 'LOGIN.ERROR.CONNECTION';
    }
    return fallback;
  }
}
