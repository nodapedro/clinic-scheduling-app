import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, defer, finalize, map, of, shareReplay, throwError } from 'rxjs';
import { ApiError, normalizeApiError } from './api-error';

export const CSRF_URL = '/api/security/csrf-token';
export const CSRF_HEADER = 'X-CSRF-Token';

export function readCsrfToken(body: unknown): string {
  const token = typeof body === 'object' && body !== null && 'csrfToken' in body
    ? body.csrfToken : undefined;
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    throw new ApiError(200, 'INVALID_RESPONSE');
  }
  return token;
}

@Injectable({ providedIn: 'root' })
export class CsrfTokenService {
  // Bypass interceptors for the bootstrap GET, preventing recursive token acquisition.
  private readonly http = new HttpClient(inject(HttpBackend));
  private token: string | undefined;
  private pending: Observable<string> | undefined;
  private generation = 0;

  getToken(): Observable<string> {
    return defer(() => {
      if (this.token) return of(this.token);
      if (this.pending) return this.pending;
      const generation = this.generation;
      const request: Observable<string> = this.http.get<unknown>(CSRF_URL, { withCredentials: true }).pipe(
        map(body => {
          // Never let an obsolete bootstrap overwrite a newer session's token.
          if (generation !== this.generation) throw new ApiError(0, 'SESSION_CHANGED');
          return this.token = readCsrfToken(body);
        }),
        catchError(error => throwError(() => normalizeApiError(error))),
        finalize(() => {
          if (this.pending === request) this.pending = undefined;
        }),
        shareReplay({ bufferSize: 1, refCount: true }),
      );
      this.pending = request;
      return request;
    });
  }

  replace(token: string): void {
    this.clear();
    this.token = token;
  }

  clear(): void {
    this.generation++;
    this.token = undefined;
    this.pending = undefined;
  }
}
