import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, catchError, defer, of, switchMap, tap, throwError } from 'rxjs';
import { normalizeApiError } from './api-error';
import { CSRF_HEADER, CsrfTokenService, readCsrfToken } from './csrf-token.service';

// Only the application's root-relative API is in scope, never third-party URLs.
export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) return next(request);
  const csrf = inject(CsrfTokenService);
  const method = request.method.toUpperCase();
  const path = request.url.split('?')[0];
  const safe = ['GET', 'HEAD', 'OPTIONS'].includes(method);
  const login = method === 'POST' && path === '/api/auth/login';
  const logout = method === 'POST' && path === '/api/auth/logout';
  const authenticatedRequest = request.clone({ withCredentials: true });

  return defer((): Observable<string | undefined> =>
    safe ? of(undefined) : csrf.getToken(),
  ).pipe(
    switchMap(token => next(token === undefined ? authenticatedRequest : authenticatedRequest.clone({
      setHeaders: { [CSRF_HEADER]: token },
    }))),
    tap(event => {
      if (!(event instanceof HttpResponse)) return;
      if (login) {
        // The backend regenerated the session even if the response is malformed.
        csrf.clear();
        csrf.replace(readCsrfToken(event.body));
      } else if (logout) {
        csrf.clear();
      }
    }),
    catchError(error => {
      const normalized = normalizeApiError(error);
      if (['INVALID_CSRF_TOKEN', 'SESSION_EXPIRED', 'UNAUTHORIZED'].includes(normalized.code)
          || ((login || logout) && (normalized.code === 'INVALID_RESPONSE'
              || normalized.status === 0 || normalized.status >= 500))) {
        csrf.clear();
      }
      // No automatic retry: even a failed network response may follow a committed write.
      return throwError(() => normalized);
    }),
  );
};
