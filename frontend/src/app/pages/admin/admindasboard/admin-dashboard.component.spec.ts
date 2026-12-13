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

  it('returns teachers to their own login when they sign out', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.componentInstance.logout();
    expect(navigate).toHaveBeenCalledOnceWith(['/admin']);
  });
});
