import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { catchError, debounceTime, of, Subject, Subscription, switchMap } from 'rxjs';
import { AuthService } from '../../../services/auth.service';
import { CenterService } from '../../../services/center.service';
import { Center } from '../../../models/center/center.model';
import { FeedbackModalComponent } from '../../../shared/feedback-modal.component';

@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, FeedbackModalComponent],
  templateUrl: './admin-login.component.html',
  styleUrls: ['./admin-login.component.scss']
})
export class AdminLoginComponent implements OnInit, OnDestroy {
  email = '';
  password = '';
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly showSetupForm = signal(false);
  readonly isSubmittingSetup = signal(false);
  readonly setupErrorMessage = signal<string | null>(null);
  readonly centerResults = signal<Center[]>([]);
  readonly selectedCenter = signal<Center | null>(null);
  readonly isSearchingCenters = signal(false);
  readonly centerSearchError = signal<string | null>(null);
  setupName = '';
  setupEmail = '';
  setupPassword = '';
  setupPasswordConfirmation = '';
  setupToken = '';
  centerQuery = '';
  private readonly centerSearch = new Subject<string>();
  private centerSearchSubscription?: Subscription;

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly centerService: CenterService
  ) {}

  ngOnInit(): void {
    this.centerSearchSubscription = this.centerSearch.pipe(
      debounceTime(300),
      switchMap(query => {
        if (query.length < 2) {
          this.centerResults.set([]);
          this.isSearchingCenters.set(false);
          return of([]);
        }
        this.isSearchingCenters.set(true);
        this.centerSearchError.set(null);
        return this.centerService.search(query).pipe(catchError(() => {
          this.centerSearchError.set('LOGIN.SETUP.ERROR.CENTER_SEARCH');
          return of([]);
        }));
      })
    ).subscribe(centers => {
      this.centerResults.set(centers);
      this.isSearchingCenters.set(false);
    });
  }

  ngOnDestroy(): void {
    this.centerSearchSubscription?.unsubscribe();
  }

  login(): void {
    if (this.isLoading()) {
      return;
    }

    this.errorMessage.set(null);
    this.isLoading.set(true);
    this.authService.loginAdmin(this.email.trim(), this.password).subscribe({
      next: () => this.router.navigate(['/admin/overview']),
      error: error => {
        this.errorMessage.set(this.getErrorMessage(error));
        this.isLoading.set(false);
      }
    });
  }

  toggleSetupForm(): void {
    if (this.isLoading() || this.isSubmittingSetup()) return;
    this.showSetupForm.update(show => !show);
    this.setupErrorMessage.set(null);
    this.errorMessage.set(null);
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
    if (this.isSubmittingSetup()) return;
    this.isSubmittingSetup.set(true);
    this.setupErrorMessage.set(null);
    this.authService.setupFirstAdmin(nombre, email, this.setupPassword, this.setupToken.trim(), center.id).subscribe({
      next: () => {
        this.setupToken = '';
        this.setupPassword = '';
        this.setupPasswordConfirmation = '';
        this.router.navigate(['/admin/overview']);
      },
      error: error => {
        this.setupErrorMessage.set(this.getSetupErrorMessage(error));
        this.isSubmittingSetup.set(false);
      }
    });
  }

  private getSetupErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) return 'LOGIN.SETUP.ERROR.INVALID_DATA';
      if (error.status === 403) return 'LOGIN.SETUP.ERROR.INVALID_TOKEN';
      if (error.status === 409) return 'LOGIN.SETUP.ERROR.ALREADY_CREATED';
      if (error.status === 429) return 'LOGIN.SETUP.ERROR.RATE_LIMIT';
      if (error.status === 503) return 'LOGIN.SETUP.ERROR.DISABLED';
      if (error.status === 0) return 'LOGIN.ERROR.CONNECTION';
    }
    return 'LOGIN.SETUP.ERROR.GENERIC';
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) {
        return 'ADMIN_LOGIN.ERROR.INVALID_CREDENTIALS';
      }
      if (error.status === 429) {
        return 'ADMIN_LOGIN.ERROR.RATE_LIMIT';
      }
      if (error.status === 0) {
        return 'ADMIN_LOGIN.ERROR.CONNECTION';
      }
    }
    return 'ADMIN_LOGIN.ERROR.GENERIC';
  }
}
