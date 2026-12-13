import { Component, computed, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { AuthService, LoginStudent } from '../../services/auth.service';
import { Center } from '../../models/center/center.model';
import { CenterService } from '../../services/center.service';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';
import { FeedbackModalComponent } from '../../shared/feedback-modal.component';
import { Subject, Subscription, debounceTime, distinctUntilChanged, switchMap } from 'rxjs';

interface Curso {
  id: number;
  name: string;
}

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
  readonly setupHasAdmin = signal<boolean | null>(null);
  readonly isCheckingSetup = signal(false);
  readonly isSubmittingSetup = signal(false);
  readonly setupErrorMessage = signal<string | null>(null);
  readonly centerResults = signal<Center[]>([]);
  readonly selectedCenter = signal<Center | null>(null);
  readonly isSearchingCenters = signal(false);
  readonly centerSearchError = signal<string | null>(null);
  readonly centerId = signal<number | null>(null);
  readonly personalStudentId = signal<number | null>(null);
  readonly personalAccessToken = signal<string | null>(null);
  readonly showSetupForm = signal(false);
  readonly errorMessage = signal<string | null>(null);
  setupName = '';
  setupEmail = '';
  setupPassword = '';
  setupPasswordConfirmation = '';
  setupToken = '';
  linkPin = '';
  centerQuery = '';
  private readonly centerSearch = new Subject<string>();
  private centerSearchSubscription?: Subscription;
  private routeSubscription?: Subscription;
  readonly cursos: Curso[] = Array.from({ length: 6 }, (_, index) => {
    const curso = index + 1;
    return { id: curso, name: `${curso}º de Primaria` };
  });
  readonly filteredAlumnos = computed(() => {
    const curso = this.selectedCurso();
    const centerId = this.centerId();
    return curso === null
      ? []
      : this.students().filter(student =>
        student.curso === curso
        && (
          centerId === null
          || student.center_id === undefined
          || student.center_id === null
          || student.center_id === centerId
        )
      );
  });

  constructor(
    private readonly router: Router,
    private readonly authService: AuthService,
    private readonly centerService: CenterService,
    private readonly route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.initializeCenterSearch();
    this.routeSubscription = this.route.queryParamMap.subscribe(params => {
      const centerId = Number(params.get('center_id'));
      const studentId = Number(params.get('student_id'));
      const accessToken = params.get('access_token');
      this.centerId.set(
        Number.isInteger(centerId) && centerId > 0 ? centerId : null
      );
      this.personalStudentId.set(
        Number.isInteger(studentId) && studentId > 0 ? studentId : null
      );
      const parsedAccessToken = accessToken && accessToken.length > 0
        ? accessToken
        : null;
      this.personalAccessToken.set(parsedAccessToken);
      if (parsedAccessToken !== null && this.personalStudentId() !== null) {
        this.selectedAlumno.set({
          id: this.personalStudentId() as number,
          nombre: '',
          curso: 0,
          center_id: this.centerId()
        });
        this.currentStep.set('pin');
      }
    });
    this.loadSetupStatus();
  }

  ngOnDestroy(): void {
    this.centerSearchSubscription?.unsubscribe();
    this.routeSubscription?.unsubscribe();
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
          if (this.personalAccessToken() === null) {
            this.cargarAlumnos();
          } else {
            this.students.set([]);
            this.isLoading.set(false);
          }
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
    if (
      this.setupHasAdmin() !== true
      || this.personalAccessToken() !== null
    ) {
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.authService.getLoginStudents(undefined, this.centerId() ?? undefined).subscribe({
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

  onCenterSearch(value: string): void {
    this.centerQuery = value;
    this.selectedCenter.set(null);
    this.centerSearchError.set(null);
    this.centerSearch.next(value.trim());
  }

  selectCenter(center: Center): void {
    this.selectedCenter.set(center);
    this.centerQuery = `${center.name} — ${center.municipality} (${center.official_code})`;
    this.centerResults.set([]);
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

  toggleSetupForm(): void {
    this.showSetupForm.update(show => !show);
    this.setupErrorMessage.set(null);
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
    if (this.personalAccessToken() !== null) {
      this.verifyLink();
      return;
    }
    if (!alumno || !/^[0-9]{4}$/.test(this.pinCode()) || this.isAuthenticating()) {
      return;
    }

    this.authenticate(alumno);
  }

  verifyLink(): void {
    const alumno = this.selectedAlumno();
    const accessToken = this.personalAccessToken();
    if (
      !alumno
      || accessToken === null
      || !/^[0-9]{4}$/.test(this.linkPin)
      || this.isAuthenticating()
    ) {
      this.errorMessage.set('LOGIN.ERROR.LINK_PIN_REQUIRED');
      return;
    }

    this.authenticate(alumno, accessToken);
  }

  isValidLinkPin(): boolean {
    return /^[0-9]{4}$/.test(this.linkPin);
  }

  private authenticate(alumno: LoginStudent, accessToken?: string): void {
    this.isAuthenticating.set(true);
    this.errorMessage.set(null);
    const login = accessToken !== undefined
      ? this.authService.linkLogin(
        alumno.id,
        accessToken,
        this.linkPin
      )
      : this.authService.quickLogin(alumno.id, this.pinCode());
    login.subscribe({
      next: () => {
        this.pinCode.set('');
        this.linkPin = '';
        this.router.navigate(['/menu']);
      },
      error: error => {
        this.errorMessage.set(this.getErrorMessage(
          error,
          accessToken !== undefined
            ? 'LOGIN.ERROR.INVALID_LINK'
            : 'LOGIN.ERROR.INVALID_PIN'
        ));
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
      this.linkPin = '';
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
    const center = this.selectedCenter();
    if (!center) {
      this.setupErrorMessage.set('LOGIN.SETUP.ERROR.CENTER_REQUIRED');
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
      this.setupToken.trim(),
      center.id
    ).subscribe({
      next: () => {
        this.setupToken = '';
        this.setupPassword = '';
        this.setupPasswordConfirmation = '';
        this.showSetupForm.set(false);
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

  private initializeCenterSearch(): void {
    this.centerSearchSubscription = this.centerSearch.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap(query => {
        if (query.length < 2) {
          this.centerResults.set([]);
          this.isSearchingCenters.set(false);
          return [];
        }
        this.isSearchingCenters.set(true);
        this.centerSearchError.set(null);
        return this.centerService.search(query);
      })
    ).subscribe({
      next: centers => {
        this.centerResults.set(centers);
        this.isSearchingCenters.set(false);
      },
      error: () => {
        this.centerResults.set([]);
        this.centerSearchError.set('LOGIN.SETUP.ERROR.CENTER_SEARCH');
        this.isSearchingCenters.set(false);
      }
    });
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
