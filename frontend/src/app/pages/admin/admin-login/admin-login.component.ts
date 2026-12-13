import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { AuthService } from '../../../services/auth.service';
import { FeedbackModalComponent } from '../../../shared/feedback-modal.component';

@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, FeedbackModalComponent],
  templateUrl: './admin-login.component.html',
  styleUrls: ['./admin-login.component.scss']
})
export class AdminLoginComponent {
  email = '';
  password = '';
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router
  ) {}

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

  goToStudentLogin(): void {
    this.router.navigate(['/login']);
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
