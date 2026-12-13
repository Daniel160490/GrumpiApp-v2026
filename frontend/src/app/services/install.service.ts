import { Injectable, signal } from '@angular/core';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

@Injectable({ providedIn: 'root' })
export class InstallService {
  readonly available = signal(false);
  readonly installed = signal(
    window.matchMedia('(display-mode: standalone)').matches
      || ('standalone' in navigator && navigator.standalone === true)
  );
  readonly error = signal(false);
  private promptEvent: InstallPromptEvent | null = null;

  constructor() {
    window.addEventListener('beforeinstallprompt', event => {
      if (!this.isInstallPrompt(event)) return;
      event.preventDefault();
      this.promptEvent = event;
      this.available.set(true);
      this.error.set(false);
    });
    window.addEventListener('appinstalled', () => {
      this.promptEvent = null;
      this.available.set(false);
      this.installed.set(true);
    });
  }

  async install(): Promise<void> {
    const prompt = this.promptEvent;
    if (!prompt) return;
    this.promptEvent = null;
    this.available.set(false);
    this.error.set(false);
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      this.error.set(true);
    }
  }

  private isInstallPrompt(event: Event): event is InstallPromptEvent {
    return 'prompt' in event && typeof event.prompt === 'function' && 'userChoice' in event;
  }
}
