import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly dark = signal(localStorage.getItem('grumpis-theme') === 'dark');

  constructor() {
    this.apply();
  }

  toggle(): void {
    this.dark.update(value => !value);
    localStorage.setItem('grumpis-theme', this.dark() ? 'dark' : 'light');
    this.apply();
  }

  private apply(): void {
    this.document.documentElement.dataset['theme'] = this.dark() ? 'dark' : 'light';
  }
}
