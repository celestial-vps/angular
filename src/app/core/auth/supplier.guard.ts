import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const supplierGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.user()) return router.createUrlTree(['/login']);
  return auth.user()?.role === 'supplier' ? true : router.createUrlTree(['/']);
};
