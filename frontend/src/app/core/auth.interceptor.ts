import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

const withToken = (request: HttpRequest<unknown>, token: string | null) =>
  token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

/** Ajoute le jeton d'accès et rejoue une fois la requête après un rafraîchissement. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/') || request.url.includes('/auth/')) return next(request);
  const injector = inject(Injector);
  const auth = injector.get(AuthService);
  return next(withToken(request, auth.accessToken)).pipe(
    catchError((error: HttpErrorResponse) => {
      const code = (error.error as { code?: string } | null)?.code;
      if (error.status === 403 && code === 'PASSWORD_CHANGE_REQUIRED') {
        void injector.get(Router).navigateByUrl('/nouveau-mot-de-passe');
      }
      if (error.status !== 401 || !auth.user()) return throwError(() => error);
      return from(auth.refresh()).pipe(
        switchMap((renewed) => {
          if (renewed) return next(withToken(request, auth.accessToken));
          void auth.sessionLost();
          return throwError(() => error);
        }),
      );
    }),
  );
};
