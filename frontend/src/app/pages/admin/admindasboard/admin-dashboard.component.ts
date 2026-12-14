// admin-dashboard.component.ts
import { Component, HostListener, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { ThemeService } from '../../../services/theme.service';
import { TranslateModule } from '@ngx-translate/core';
import { AccessibilitySettingsComponent } from '../../../shared/accessibility-settings.component';

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, AccessibilitySettingsComponent],
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.scss']
})
export class AdminDashboardComponent {
  readonly menuOpen = signal(false);

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
    readonly theme: ThemeService
  ) {}

  @HostListener('document:keydown.escape')
  closeMenu(): void {
    this.menuOpen.set(false);
  }

  toggleMenu(): void {
    this.menuOpen.update(open => !open);
  }
  
  logout(): void {
    this.authService.logout();
    this.router.navigate(['/admin']);
  }
}