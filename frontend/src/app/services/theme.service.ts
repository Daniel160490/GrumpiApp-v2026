import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly dark = signal(localStorage.getItem('grumpis-theme') === 'dark');
  readonly adminDark = signal(localStorage.getItem('grumpis-admin-theme') === 'dark');
  private area: 'student' | 'admin' = 'student';

  constructor() {
    this.apply();
  }

  toggle(): void {
    this.dark.update(value => !value);
    localStorage.setItem('grumpis-theme', this.dark() ? 'dark' : 'light');
    this.apply();
  }

  toggleAdmin(): void {
    this.adminDark.update(value => !value);
    localStorage.setItem('grumpis-admin-theme', this.adminDark() ? 'dark' : 'light');
    this.apply();
  }

  setArea(area: 'student' | 'admin'): void {
    this.area = area;
    this.apply();
  }

  private apply(): void {
    const dark = this.area === 'admin' ? this.adminDark() : this.dark();
    this.document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
  }
}
