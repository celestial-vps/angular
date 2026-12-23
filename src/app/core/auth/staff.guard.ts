import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Store staff who serve customers at the counter: admin, cashier, and salesman. */
const STAFF_ROLES = new Set(['admin', 'cashier', 'kasir', 'salesman']);

export const staffGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = auth.user();
  if (!user) return router.createUrlTree(['/login']);
  return STAFF_ROLES.has(user.role) ? true : router.createUrlTree(['/']);
};
