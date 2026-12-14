import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';

export type TextSize = 'normal' | 'large' | 'extra-large';

@Injectable({ providedIn: 'root' })
export class AccessibilityService {
  private readonly document = inject(DOCUMENT);
  readonly textSize = signal<TextSize>(this.readTextSize());
  readonly spacing = signal(localStorage.getItem('grumpis-readable-spacing') === 'true');
  readonly highContrast = signal(localStorage.getItem('grumpis-high-contrast') === 'true');

  constructor() {
    this.apply();
  }

  setTextSize(size: TextSize): void {
    this.textSize.set(size);
    localStorage.setItem('grumpis-text-size', size);
    this.apply();
  }

  toggleSpacing(): void {
    this.spacing.update(value => !value);
    localStorage.setItem('grumpis-readable-spacing', String(this.spacing()));
    this.apply();
  }

  toggleHighContrast(): void {
    this.highContrast.update(value => !value);
    localStorage.setItem('grumpis-high-contrast', String(this.highContrast()));
    this.apply();
  }

  private readTextSize(): TextSize {
    const stored = localStorage.getItem('grumpis-text-size');
    return stored === 'large' || stored === 'extra-large' ? stored : 'normal';
  }

  private apply(): void {
    const root = this.document.documentElement;
    root.dataset['textSize'] = this.textSize();
    root.dataset['readableSpacing'] = String(this.spacing());
    root.dataset['highContrast'] = String(this.highContrast());
  }
}
