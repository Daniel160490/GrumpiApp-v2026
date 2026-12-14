import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { AdminSettingsComponent } from './admin-settings.component';
import { ThemeService } from '../../../services/theme.service';
import { UpdateService } from '../../../services/update.service';
import { expectDarkContrast } from '../../../shared/theme-contrast-testing';

describe('AdminSettingsComponent', () => {
  let fixture: ComponentFixture<AdminSettingsComponent>;
  const keys = ['grumpis-theme', 'grumpis-admin-theme', 'grumpis-text-size',
    'grumpis-readable-spacing', 'grumpis-high-contrast'];
  const available = signal(false);
  const notes = signal<{ es: string[]; en: string[] } | null>(null);
  let check: jasmine.Spy;
  let reload: jasmine.Spy;

  beforeEach(() => {
    keys.forEach(key => localStorage.removeItem(key));
    available.set(false);
    notes.set(null);
    check = jasmine.createSpy('check').and.resolveTo();
    reload = jasmine.createSpy('reload');
    TestBed.configureTestingModule({
      imports: [AdminSettingsComponent],
      providers: [
        provideRouter([]), provideTranslateService(),
        { provide: UpdateService, useValue: {
          checking: signal(false), available, error: signal(false), checked: signal(true),
          notes, check, reload
        } }
      ]
    });
    TestBed.inject(ThemeService).setArea('admin');
    fixture = TestBed.createComponent(AdminSettingsComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    keys.forEach(key => localStorage.removeItem(key));
    delete document.documentElement.dataset['theme'];
    delete document.documentElement.dataset['textSize'];
    delete document.documentElement.dataset['readableSpacing'];
    delete document.documentElement.dataset['highContrast'];
  });

  it('retains the independent teacher theme and shared accessibility settings', () => {
    const themeSwitch: HTMLButtonElement = fixture.nativeElement.querySelector('.theme-card [role="switch"]');
    expect(themeSwitch.getAttribute('aria-checked')).toBe('false');
    themeSwitch.click();
    const sizes: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('.size-options button');
    const switches: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('app-accessibility-settings [role="switch"]');
    sizes[2].click();
    switches[0].click();
    switches[1].click();
    fixture.detectChanges();

    expect(themeSwitch.getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(localStorage.getItem('grumpis-admin-theme')).toBe('dark');
    expect(localStorage.getItem('grumpis-theme')).toBeNull();
    expect(localStorage.getItem('grumpis-text-size')).toBe('extra-large');
    expect(localStorage.getItem('grumpis-readable-spacing')).toBe('true');
    expect(localStorage.getItem('grumpis-high-contrast')).toBe('true');
    fixture.destroy();
    fixture = TestBed.createComponent(AdminSettingsComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.theme-card [role="switch"]').getAttribute('aria-checked')).toBe('true');
    expect(fixture.nativeElement.querySelector('.size-options button[aria-pressed="true"]').textContent)
      .toContain('ACCESSIBILITY.EXTRA_LARGE');
  });

  it('checks for updates and offers the new release and reload', () => {
    expect(check).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('SETTINGS.UPDATE_CURRENT');
    available.set(true);
    notes.set({ es: ['Mejora disponible'], en: ['Improvement available'] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Mejora disponible');
    fixture.nativeElement.querySelector('.check-update').click();
    fixture.nativeElement.querySelector('.update-now').click();
    expect(check).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('keeps the settings readable in dark mode', () => {
    expectDarkContrast(fixture.nativeElement, [
      '.settings-header h1', '.theme-card h2', '.theme-card p', '.theme-state',
      '.check-update', '.accessibility-settings h2', '.accessibility-settings p',
      '.size-options button', '.size-options button[aria-pressed="true"]'
    ]);
  });
});
