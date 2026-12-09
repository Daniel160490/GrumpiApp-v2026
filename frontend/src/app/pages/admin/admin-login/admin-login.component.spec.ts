import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { provideTranslateService, TranslateLoader } from '@ngx-translate/core';
import { AuthService } from '../../../services/auth.service';
import { AdminLoginComponent } from './admin-login.component';

describe('AdminLoginComponent', () => {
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
