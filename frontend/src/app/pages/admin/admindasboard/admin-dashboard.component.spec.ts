import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { AdminDashboardComponent } from './admin-dashboard.component';
import { provideTranslateService } from '@ngx-translate/core';

describe('AdminDashboardComponent', () => {
  let fixture: ComponentFixture<AdminDashboardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [provideRouter([]), provideTranslateService(), { provide: AuthService, useValue: { logout: () => undefined } }]
    });
    fixture = TestBed.createComponent(AdminDashboardComponent);
    fixture.detectChanges();
  });

  it('opens and closes the navigation with the toggle and Escape', () => {
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.menu-toggle');
    const nav: HTMLElement = fixture.nativeElement.querySelector('.admin-sidebar');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(nav.classList.contains('is-open')).toBeTrue();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(nav.classList.contains('is-open')).toBeFalse();
  });

  it('keeps only a settings link in the navigation and closes the mobile menu on selection', () => {
    const nav: HTMLElement = fixture.nativeElement.querySelector('.admin-sidebar');
    const link = nav.querySelector<HTMLAnchorElement>('.settings-link')!;
    expect(link.getAttribute('href')).toBe('/admin/settings');
    expect(link.textContent).toContain('SETTINGS.TITLE');
    expect(link.querySelector('img')?.getAttribute('src')).toBe('assets/menu/settings.svg');
    expect(nav.querySelector('app-accessibility-settings')).toBeNull();
    expect(nav.querySelector('[role="switch"]')).toBeNull();
    fixture.componentInstance.toggleMenu();
    fixture.detectChanges();
    link.addEventListener('click', event => event.preventDefault(), { once: true });
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.menuOpen()).toBeFalse();
  });

  it('returns teachers to their own login when they sign out', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.componentInstance.logout();
    expect(navigate).toHaveBeenCalledOnceWith(['/admin']);
  });
});
