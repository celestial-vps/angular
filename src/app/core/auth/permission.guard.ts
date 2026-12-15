import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './auth.service';

export const permissionGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const required = (route.data['permissions'] as string[] | undefined) ?? [];

  return auth.loadPermissions().pipe(
    map((granted) => required.some((permission) => granted.includes(permission))
      ? true
      : router.createUrlTree(['/'])),
    catchError(() => of(router.createUrlTree(['/']))),
  );
};
