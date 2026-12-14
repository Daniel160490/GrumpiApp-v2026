import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { InstallService } from './services/install.service';
import { ThemeService } from './services/theme.service';
import { AccessibilityService } from './services/accessibility.service';
import { FeedbackModalComponent } from './shared/feedback-modal.component';
import { ConfirmationService } from './shared/confirmation.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, FeedbackModalComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  private readonly installService = inject(InstallService);
  private readonly themeService = inject(ThemeService);
  private readonly accessibility = inject(AccessibilityService);
  readonly confirmations = inject(ConfirmationService);
  title = 'GrumpiApp';

  constructor() {
    if ('serviceWorker' in navigator) {
      const workerUrl = new URL('push-worker.js', document.baseURI).href;
      void navigator.serviceWorker.getRegistration(workerUrl).then(registration => {
        if ([registration?.active, registration?.waiting, registration?.installing]
          .some(worker => worker?.scriptURL === workerUrl)) {
          return registration?.update();
        }
        return undefined;
      }).catch(error => console.error('No se pudo actualizar el service worker de avisos.', error));
    }
    inject(Router).events.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(event => {
      if (event instanceof NavigationStart) this.confirmations.cancelAll();
      if (event instanceof NavigationEnd) {
        this.themeService.setArea(/^\/admin(?:\/|\?|#|$)/.test(event.urlAfterRedirects) ? 'admin' : 'student');
      }
    });
  }
}
