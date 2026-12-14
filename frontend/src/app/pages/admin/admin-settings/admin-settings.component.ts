import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ThemeService } from '../../../services/theme.service';
import { UpdateService } from '../../../services/update.service';
import { AccessibilitySettingsComponent } from '../../../shared/accessibility-settings.component';
import { FeedbackModalComponent } from '../../../shared/feedback-modal.component';

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule, TranslateModule, AccessibilitySettingsComponent, FeedbackModalComponent],
  templateUrl: './admin-settings.component.html',
  styleUrls: ['./admin-settings.component.scss']
})
export class AdminSettingsComponent {
  constructor(
    readonly theme: ThemeService,
    readonly updates: UpdateService,
    readonly translate: TranslateService
  ) {
    void this.updates.check();
  }
}
