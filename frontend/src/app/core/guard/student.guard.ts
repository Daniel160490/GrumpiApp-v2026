import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

export const studentGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  return authService.hasStudentSession()
    ? true
    : inject(Router).parseUrl(authService.getStudentLoginUrl());
};
