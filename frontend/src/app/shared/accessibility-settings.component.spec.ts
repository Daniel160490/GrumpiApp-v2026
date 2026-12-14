import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { AccessibilityService } from '../services/accessibility.service';
import { AccessibilitySettingsComponent } from './accessibility-settings.component';
import { expectDarkContrast } from './theme-contrast-testing';

describe('AccessibilitySettingsComponent', () => {
  let fixture: ComponentFixture<AccessibilitySettingsComponent>;

  beforeEach(() => {
    localStorage.removeItem('grumpis-text-size');
    localStorage.removeItem('grumpis-readable-spacing');
    localStorage.removeItem('grumpis-high-contrast');
    TestBed.configureTestingModule({
      imports: [AccessibilitySettingsComponent],
      providers: [provideTranslateService()]
    });
    fixture = TestBed.createComponent(AccessibilitySettingsComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.removeItem('grumpis-text-size');
    localStorage.removeItem('grumpis-readable-spacing');
    localStorage.removeItem('grumpis-high-contrast');
    delete document.documentElement.dataset['textSize'];
    delete document.documentElement.dataset['readableSpacing'];
    delete document.documentElement.dataset['highContrast'];
  });

  it('updates text size and exposes the two options as named switches', () => {
    const sizes: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('.size-options button');
    const switches: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('[role="switch"]');
    expect(switches.length).toBe(2);
    expect(switches[0].getAttribute('aria-label')).toBe('ACCESSIBILITY.SPACING');
    expect(switches[1].getAttribute('aria-label')).toBe('ACCESSIBILITY.CONTRAST');
    expect(switches[0].getAttribute('aria-checked')).toBe('false');
    expect(switches[1].getAttribute('aria-checked')).toBe('false');
    sizes[2].click();
    switches[0].click();
    switches[1].click();
    fixture.detectChanges();
    const settings = TestBed.inject(AccessibilityService);
    expect(settings.textSize()).toBe('extra-large');
    expect(settings.spacing()).toBeTrue();
    expect(settings.highContrast()).toBeTrue();
    expect(sizes[2].getAttribute('aria-pressed')).toBe('true');
    expect(switches[0].getAttribute('aria-checked')).toBe('true');
    expect(switches[1].getAttribute('aria-checked')).toBe('true');
    expect(switches[0].classList.contains('active')).toBeTrue();
    switches[0].click();
    switches[1].click();
    fixture.detectChanges();
    expect(switches[0].getAttribute('aria-checked')).toBe('false');
    expect(switches[1].getAttribute('aria-checked')).toBe('false');
    expect(localStorage.getItem('grumpis-readable-spacing')).toBe('false');
    expect(localStorage.getItem('grumpis-high-contrast')).toBe('false');
  });

  it('uses a decorative icon and legible text size controls in dark mode', () => {
    const icon: HTMLImageElement = fixture.nativeElement.querySelector('h2 img');
    expect(icon.getAttribute('src')).toBe('assets/menu/accessibility.svg');
    expect(icon.alt).toBe('');
    expectDarkContrast(fixture.nativeElement, ['.size-options button', '.size-options button[aria-pressed="true"]']);
  });
});
