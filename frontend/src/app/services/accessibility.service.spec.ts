import { TestBed } from '@angular/core/testing';
import { AccessibilityService } from './accessibility.service';

describe('AccessibilityService', () => {
  const keys = ['grumpis-text-size', 'grumpis-readable-spacing', 'grumpis-high-contrast'];
  let root: HTMLElement;

  beforeEach(() => {
    keys.forEach(key => localStorage.removeItem(key));
    root = document.createElement('app-root');
    root.innerHTML = '<p>Texto de ejemplo</p><button type="button">Botón</button>';
    document.body.appendChild(root);
  });

  afterEach(() => {
    root.remove();
    keys.forEach(key => localStorage.removeItem(key));
    delete document.documentElement.dataset['textSize'];
    delete document.documentElement.dataset['readableSpacing'];
    delete document.documentElement.dataset['highContrast'];
    delete document.documentElement.dataset['theme'];
  });

  it('persists and restores the three settings on the document', () => {
    const service = TestBed.inject(AccessibilityService);
    service.setTextSize('extra-large');
    service.toggleSpacing();
    service.toggleHighContrast();

    const restored = TestBed.runInInjectionContext(() => new AccessibilityService());
    expect(restored.textSize()).toBe('extra-large');
    expect(restored.spacing()).toBeTrue();
    expect(restored.highContrast()).toBeTrue();
    expect(document.documentElement.dataset['textSize']).toBe('extra-large');
    expect(document.documentElement.dataset['readableSpacing']).toBe('true');
    expect(document.documentElement.dataset['highContrast']).toBe('true');
  });

  it('scales and spaces text and applies readable contrast in both themes', () => {
    const service = TestBed.inject(AccessibilityService);
    const text = root.querySelector('p')!;
    const button = root.querySelector('button')!;
    const initialSize = parseFloat(getComputedStyle(text).fontSize);
    service.setTextSize('extra-large');
    service.toggleSpacing();
    expect(parseFloat(getComputedStyle(text).fontSize)).toBeCloseTo(initialSize * 1.25, 1);
    expect(parseFloat(getComputedStyle(text).lineHeight)).toBeGreaterThan(parseFloat(getComputedStyle(text).fontSize) * 1.6);
    expect(parseFloat(getComputedStyle(text).letterSpacing)).toBeGreaterThan(0);

    service.toggleHighContrast();
    for (const [theme, foreground, background] of [
      ['light', 'rgb(17, 17, 17)', 'rgb(255, 255, 255)'],
      ['dark', 'rgb(255, 255, 255)', 'rgb(0, 0, 0)']
    ]) {
      document.documentElement.dataset['theme'] = theme;
      expect(getComputedStyle(button).color).toBe(foreground);
      expect(getComputedStyle(button).backgroundColor).toBe(background);
      expect(getComputedStyle(button).outlineStyle).not.toBe('none');
    }
    service.toggleHighContrast();
    expect(document.documentElement.dataset['highContrast']).toBe('false');
  });
});
