import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, switchMap, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const isAuthRequest =
    request.url.includes('/auth/login') || request.url.includes('/auth/refresh');
  const accessToken = auth.accessToken();
  const authorized = accessToken
    ? request.clone({ setHeaders: { Authorization: `Bearer ${accessToken}` } })
    : request;

  return next(authorized).pipe(
    catchError((error: unknown) => {
      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== 401 ||
        isAuthRequest
      ) {
        return throwError(() => error);
      }

      const expireSession = (sessionError: unknown) => {
        auth.clear();
        void router.navigate(['/login'], {
          queryParams: { reason: 'session-expired' },
          replaceUrl: true,
        });
        return throwError(() => sessionError);
      };
      if (!auth.refreshToken()) return expireSession(error);

      return auth.refresh().pipe(
        catchError(expireSession),
        switchMap(() => {
          const renewedToken = auth.accessToken();
          const retry = next(
            renewedToken
              ? request.clone({ setHeaders: { Authorization: `Bearer ${renewedToken}` } })
              : request,
          );
          return retry.pipe(
            catchError((retryError: unknown) => {
              if (retryError instanceof HttpErrorResponse && retryError.status === 401) {
                return expireSession(retryError);
              }
              return throwError(() => retryError);
            }),
          );
        }),
      );
    }),
    map((event) => {
      if (
        event instanceof HttpResponse &&
        event.body !== null &&
        typeof event.body === 'object' &&
        'message' in event.body &&
        event.body.message === 'Success' &&
        'data' in event.body
      ) {
        return event.clone({ body: event.body.data });
      }
      return event;
    }),
  );
};
