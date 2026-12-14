import { Component, inject } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { AccessibilityService } from '../services/accessibility.service';

@Component({
  selector: 'app-accessibility-settings',
  standalone: true,
  imports: [TranslateModule],
  template: `
    <section class="accessibility-settings" [attr.aria-label]="'ACCESSIBILITY.TITLE' | translate">
      <h2><img src="assets/menu/accessibility.svg" alt="" aria-hidden="true">{{ 'ACCESSIBILITY.TITLE' | translate }}</h2>
      <p>{{ 'ACCESSIBILITY.DEVICE_HINT' | translate }}</p>
      <fieldset>
        <legend>{{ 'ACCESSIBILITY.TEXT_SIZE' | translate }}</legend>
        <div class="size-options">
          <button type="button" [attr.aria-pressed]="accessibility.textSize() === 'normal'"
                  (click)="accessibility.setTextSize('normal')">{{ 'ACCESSIBILITY.NORMAL' | translate }}</button>
          <button type="button" [attr.aria-pressed]="accessibility.textSize() === 'large'"
                  (click)="accessibility.setTextSize('large')">{{ 'ACCESSIBILITY.LARGE' | translate }}</button>
          <button type="button" [attr.aria-pressed]="accessibility.textSize() === 'extra-large'"
                  (click)="accessibility.setTextSize('extra-large')">{{ 'ACCESSIBILITY.EXTRA_LARGE' | translate }}</button>
        </div>
      </fieldset>
      <div class="setting-item">
        <span>{{ 'ACCESSIBILITY.SPACING' | translate }}</span>
        <button type="button" class="toggle-btn" role="switch" [class.active]="accessibility.spacing()"
                [attr.aria-label]="'ACCESSIBILITY.SPACING' | translate" [attr.aria-checked]="accessibility.spacing()"
                (click)="accessibility.toggleSpacing()"></button>
      </div>
      <div class="setting-item">
        <span>{{ 'ACCESSIBILITY.CONTRAST' | translate }}</span>
        <button type="button" class="toggle-btn" role="switch" [class.active]="accessibility.highContrast()"
                [attr.aria-label]="'ACCESSIBILITY.CONTRAST' | translate" [attr.aria-checked]="accessibility.highContrast()"
                (click)="accessibility.toggleHighContrast()"></button>
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; }
    h2 { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; font-size: 1.15rem; }
    h2 img { flex: 0 0 36px; width: 36px; height: 36px; }
    p { margin: 0 0 18px; color: var(--text-muted); line-height: 1.5; }
    fieldset { min-width: 0; margin: 0; padding: 0 0 18px; border: 0; }
    legend { margin-bottom: 10px; font-weight: 700; }
    .size-options { display: flex; flex-wrap: wrap; gap: 10px; }
    .size-options button { min-height: 44px; padding: 10px 16px; border: 2px solid #cbd5e1;
      border-radius: 50px; background: #f1f5f9; color: #334155; font: inherit; font-weight: 700; cursor: pointer; }
    .size-options button[aria-pressed="true"] { border-color: #1d4ed8; background: #1d4ed8; color: #fff; }
    button:focus-visible { outline: 3px solid #f59e0b; outline-offset: 3px; }
    .setting-item { display: flex; align-items: center; justify-content: space-between; gap: 12px;
      min-height: 44px; padding: 14px 0; border-top: 1px solid var(--surface-border, #e2e8f0); font-weight: 700; }
    .setting-item:last-child { padding-bottom: 0; }
    .toggle-btn { flex: 0 0 50px; }
    :host-context(.admin-sidebar) { color: #fff; }
    :host-context(.admin-sidebar) p { color: #cbd5e1; }
    :host-context(.admin-sidebar) .size-options button,
    :host-context(html[data-theme='dark']) .size-options button { background: #334155; color: #fff; border-color: #94a3b8; }
    :host-context(.admin-sidebar) .size-options button[aria-pressed="true"],
    :host-context(html[data-theme='dark']) .size-options button[aria-pressed="true"] {
      background: #1d4ed8; color: #fff; border-color: #bfdbfe;
    }
  `]
})
export class AccessibilitySettingsComponent {
  readonly accessibility = inject(AccessibilityService);
}
