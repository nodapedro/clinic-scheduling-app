import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthApi } from '../api/auth-api';
import type { LoginRequest, PublicUser, RegisterRequest } from '../api/api-contracts';
import { ApiError, normalizeApiError } from '../api/api-error';
import { CsrfTokenService } from '../api/csrf-token.service';

export type SessionState =
  | { status: 'unknown' }
  | { status: 'anonymous'; reason: 'guest' | 'signed-out' | 'expired' }
  | { status: 'authenticated'; user: PublicUser }
  | { status: 'unavailable'; error: ApiError };
export type SessionOperation = 'restore' | 'login' | 'register' | 'logout';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Wire types alone do not establish a usable session. Fail closed on malformed users.
function readUser(response: unknown): PublicUser {
  const user = isRecord(response) ? response['user'] : undefined;
  if (!isRecord(user) || typeof user['id'] !== 'string' || !user['id']
      || typeof user['fullName'] !== 'string' || !user['fullName']
      || typeof user['email'] !== 'string' || !user['email']
      || typeof user['phone'] !== 'string' || !user['phone']
      || (user['role'] !== 'CUSTOMER' && user['role'] !== 'ADMIN')) {
    throw new ApiError(200, 'INVALID_RESPONSE');
  }
  return { id: user['id'], fullName: user['fullName'], email: user['email'], phone: user['phone'], role: user['role'] };
}

function isSessionRejection(error: ApiError): boolean {
  return error.status === 401 && ['UNAUTHORIZED', 'SESSION_EXPIRED'].includes(error.code);
}

function isUncertainSession(error: ApiError): boolean {
  return error.status === 0 || error.status >= 500 || error.code === 'INVALID_RESPONSE'
    || error.code === 'INVALID_CSRF_TOKEN' || error.code === 'SESSION_CHANGED';
}

@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly auth = inject(AuthApi);
  private readonly csrf = inject(CsrfTokenService);
  private readonly current = signal<SessionState>({ status: 'unknown' });
  private readonly activeOperation = signal<SessionOperation | null>(null);
  private pendingRestore: Promise<SessionState> | undefined;
  private revision = 0;

  readonly state = this.current.asReadonly();
  readonly operation = this.activeOperation.asReadonly();
  readonly busy = computed(() => this.operation() !== null);
  readonly user = computed(() => {
    const state = this.state();
    return state.status === 'authenticated' ? state.user : null;
  });
  readonly isAuthenticated = computed(() => this.user() !== null);

  // Used by the expiry interceptor to ignore responses belonging to an older session.
  getRevision(): number { return this.revision; }

  expireIfCurrent(revision: number): void {
    if (revision !== this.revision || this.busy() || this.state().status !== 'authenticated') return;
    this.csrf.clear();
    this.revision++;
    this.current.set({ status: 'anonymous', reason: 'expired' });
  }

  restore(): Promise<SessionState> {
    if (this.pendingRestore) return this.pendingRestore;
    const request = this.run('restore', async () => {
      // Reconciliation may follow a session rotation in another tab.
      this.csrf.clear();
      this.current.set({ status: 'unknown' });
      try {
        const user = readUser(await firstValueFrom(this.auth.me()));
        this.current.set({ status: 'authenticated', user });
      } catch (cause) {
        const error = normalizeApiError(cause);
        this.csrf.clear();
        this.current.set(isSessionRejection(error)
          ? { status: 'anonymous', reason: error.code === 'SESSION_EXPIRED' ? 'expired' : 'guest' }
          : { status: 'unavailable', error });
      }
      return this.state();
    });
    this.pendingRestore = request.finally(() => { this.pendingRestore = undefined; });
    return this.pendingRestore;
  }

  login(body: LoginRequest): Promise<PublicUser> {
    return this.run('login', async () => {
      this.requireState('anonymous');
      try {
        const user = readUser(await firstValueFrom(this.auth.login(body)));
        this.current.set({ status: 'authenticated', user });
        return user;
      } catch (cause) {
        const error = normalizeApiError(cause);
        if (isUncertainSession(error)) this.markUnavailable(error);
        throw error;
      }
    });
  }

  register(body: RegisterRequest): Promise<PublicUser> {
    return this.run('register', async () => {
      this.requireState('anonymous');
      const user = readUser(await firstValueFrom(this.auth.register(body)));
      if (user.role !== 'CUSTOMER') throw new ApiError(201, 'INVALID_RESPONSE');
      // Registration creates an account, not an authenticated session.
      return user;
    });
  }

  logout(): Promise<void> {
    return this.run('logout', async () => {
      this.requireState('authenticated');
      try {
        await firstValueFrom(this.auth.logout());
      } catch (cause) {
        const error = normalizeApiError(cause);
        if (!isSessionRejection(error)) {
          if (isUncertainSession(error)) this.markUnavailable(error);
          throw error;
        }
      }
      this.csrf.clear();
      this.current.set({ status: 'anonymous', reason: 'signed-out' });
    });
  }

  private requireState(status: 'anonymous' | 'authenticated'): void {
    if (this.state().status !== status) throw new ApiError(409, 'SESSION_CHANGED');
  }

  private markUnavailable(error: ApiError): void {
    this.csrf.clear();
    this.current.set({ status: 'unavailable', error });
  }

  private async run<T>(operation: SessionOperation, action: () => Promise<T>): Promise<T> {
    if (this.busy()) throw new ApiError(409, 'SESSION_OPERATION_IN_PROGRESS');
    // A session-changing operation supersedes all previously initiated protected reads.
    this.revision++;
    this.activeOperation.set(operation);
    try {
      return await action();
    } catch (cause) {
      throw normalizeApiError(cause);
    } finally {
      this.activeOperation.set(null);
    }
  }
}
