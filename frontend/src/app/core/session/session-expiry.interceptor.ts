import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ApiError } from '../api/api-error';
import { SessionStore } from './session-store';

// Runs outside the API interceptor, observing normalized errors, not raw HTTP bodies.
export const sessionExpiryInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/') || request.url.startsWith('/api/auth/')) return next(request);
  const session = inject(SessionStore);
  const revision = session.getRevision();
  const startedDuringSessionOperation = session.busy();
  return next(request).pipe(catchError(error => {
    if (!startedDuringSessionOperation && error instanceof ApiError && error.status === 401
        && ['UNAUTHORIZED', 'SESSION_EXPIRED'].includes(error.code)) {
      session.expireIfCurrent(revision);
    }
    return throwError(() => error);
  }));
};
