import { CommonModule } from '@angular/common';
import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterModule } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { AuthService } from '../../services/auth.service';
import { InstallService } from '../../services/install.service';
import { StudentService } from '../../services/student.service';
import { NotificationService } from '../../services/notification.service';
import { ThemeService } from '../../services/theme.service';
import { UpdateService } from '../../services/update.service';
import { AVATARS } from '../../shared/avatar-assets';
import { ImageFallbackDirective } from '../../shared/image-fallback.directive';
import { FeedbackModalComponent } from '../../shared/feedback-modal.component';
import { AccessibilitySettingsComponent } from '../../shared/accessibility-settings.component';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, ImageFallbackDirective, FeedbackModalComponent, AccessibilitySettingsComponent],
  templateUrl: './settings.component.html',
  styleUrls: ['./settings.component.scss']
})
export class SettingsComponent {
  readonly avatars = AVATARS;
  readonly selectedAvatar = signal<number | null>(null);
  readonly avatarLoading = signal(false);
  readonly avatarSaving = signal(false);
  readonly avatarError = signal<string | null>(null);
  selectedLanguage: 'es' | 'en' = 'es';
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly translate: TranslateService,
    private readonly auth: AuthService,
    private readonly students: StudentService,
    readonly installService: InstallService,
    readonly notifications: NotificationService,
    readonly theme: ThemeService,
    readonly updates: UpdateService,
    private readonly router: Router
  ) {
    this.selectedLanguage = this.translate.currentLang === 'en' ? 'en' : 'es';
    void this.updates.check();
    effect(() => {
      const session = this.auth.studentSessionKey();
      this.selectedAvatar.set(null);
      this.avatarError.set(null);
      this.avatarLoading.set(false);
      this.avatarSaving.set(false);
      if (session) this.loadAvatar();
    }, { allowSignalWrites: true });
  }

  loadAvatar(): void {
    const id = this.auth.getStudentId();
    const session = this.auth.studentSessionKey();
    if (id === null || !session) return;
    this.avatarLoading.set(true);
    this.avatarError.set(null);
    this.students.getStudent(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: student => {
        if (session !== this.auth.studentSessionKey()) return;
        this.selectedAvatar.set(student.avatar_id ?? null);
        this.avatarLoading.set(false);
      },
      error: () => {
        if (session !== this.auth.studentSessionKey()) return;
        this.avatarLoading.set(false);
        this.avatarError.set('SETTINGS.AVATAR_LOAD_ERROR');
      }
    });
  }

  selectAvatar(avatarId: number): void {
    const id = this.auth.getStudentId();
    const session = this.auth.studentSessionKey();
    if (id === null || !session || this.avatarLoading() || this.avatarSaving()) return;
    this.avatarSaving.set(true);
    this.avatarError.set(null);
    this.students.updateAvatar(id, avatarId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (session !== this.auth.studentSessionKey()) return;
        this.selectedAvatar.set(response.student.avatar_id ?? null);
        this.avatarSaving.set(false);
      },
      error: () => {
        if (session !== this.auth.studentSessionKey()) return;
        this.avatarSaving.set(false);
        this.avatarError.set('SETTINGS.AVATAR_SAVE_ERROR');
      }
    });
  }

  changeLanguage(language: 'es' | 'en'): void {
    this.selectedLanguage = language;
    localStorage.setItem('language', language);
    this.translate.use(language);
  }

  logOut(): void {
    this.router.navigateByUrl(this.auth.logout());
  }
}
