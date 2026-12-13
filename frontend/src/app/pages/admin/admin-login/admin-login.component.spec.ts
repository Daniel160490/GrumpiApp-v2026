import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { provideTranslateService, TranslateLoader } from '@ngx-translate/core';
import { AuthService } from '../../../services/auth.service';
import { AdminLoginComponent } from './admin-login.component';
import { expectDarkContrast } from '../../../shared/theme-contrast-testing';

describe('AdminLoginComponent', () => {
  it('keeps login labels and fields readable in dark mode', () => {
    TestBed.configureTestingModule({
      imports: [AdminLoginComponent],
      providers: [
        { provide: AuthService, useValue: {} },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
        provideTranslateService()
      ]
    });
    const fixture = TestBed.createComponent(AdminLoginComponent);
    fixture.detectChanges();
    expectDarkContrast(fixture.nativeElement, ['.login-card h1', '.form-group label', '.form-group input', '.btn-login']);
  });

  it('sends email and password to the authentication service', () => {
    const authService = jasmine.createSpyObj<AuthService>('AuthService', ['loginAdmin']);
    authService.loginAdmin.and.returnValue(of(undefined));

    TestBed.configureTestingModule({
      imports: [AdminLoginComponent],
      providers: [
        { provide: AuthService, useValue: authService },
        {
          provide: Router,
          useValue: { navigate: jasmine.createSpy('navigate').and.returnValue(Promise.resolve(true)) }
        },
        provideTranslateService({
          loader: {
            provide: TranslateLoader,
            useValue: { getTranslation: () => of({}) }
          }
        })
      ]
    });

    const component = TestBed.createComponent(AdminLoginComponent).componentInstance;
    component.email = ' teacher@example.test ';
    component.password = 'passphrase';
    component.login();

    expect(authService.loginAdmin).toHaveBeenCalledOnceWith(
      'teacher@example.test',
      'passphrase'
    );
  });
});
