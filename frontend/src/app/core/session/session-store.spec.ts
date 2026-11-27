import { provideHttpClient, withInterceptors, withNoXsrfProtection } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../api/api-client';
import type { PublicUser } from '../api/api-contracts';
import { apiInterceptor } from '../api/api.interceptor';
import { CSRF_HEADER, CSRF_URL } from '../api/csrf-token.service';
import { sessionExpiryInterceptor } from './session-expiry.interceptor';
import { SessionStore } from './session-store';

const user: PublicUser = { id: 'example-id', fullName: 'Example Customer', email: 'customer@example.com', phone: '43999999999', role: 'CUSTOMER' };
const credentials = { email: user.email, password: 'Example passphrase' };
const registration = { ...credentials, fullName: user.fullName, phone: user.phone };
const token = 'a'.repeat(64);
const rotated = 'b'.repeat(64);
const errorBody = (code: string) => ({ error: { code, message: 'Internal message' } });

describe('SessionStore', () => {
  let session: SessionStore;
  let http: HttpTestingController;
  let api: ApiClient;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withNoXsrfProtection(), withInterceptors([sessionExpiryInterceptor, apiInterceptor])),
      provideHttpClientTesting(),
    ] });
    session = TestBed.inject(SessionStore);
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(ApiClient);
  });
  afterEach(() => http.verify());

  async function restoreGuest(): Promise<void> {
    const result = session.restore();
    http.expectOne('/api/auth/me').flush(errorBody('UNAUTHORIZED'), { status: 401, statusText: 'Unauthorized' });
    await result;
  }
  async function restoreUser(): Promise<void> {
    const result = session.restore();
    http.expectOne('/api/auth/me').flush({ user });
    await result;
  }
  function bootstrapToken(value = token): void {
    http.expectOne(CSRF_URL).flush({ csrfToken: value });
  }
  async function loginUser(value = rotated): Promise<void> {
    const result = session.login(credentials);
    bootstrapToken();
    http.expectOne('/api/auth/login').flush({ user, csrfToken: value });
    await result;
  }

  it('starts unknown and restores a session with no CSRF bootstrap', async () => {
    expect(session.state()).toEqual({ status: 'unknown' });
    const result = session.restore();
    expect(session.operation()).toBe('restore');
    http.expectNone(CSRF_URL);
    http.expectOne('/api/auth/me').flush({ user });
    expect(await result).toEqual({ status: 'authenticated', user });
    expect(session.user()).toEqual(user);
    expect(session.isAuthenticated()).toBe(true);
    expect(session.busy()).toBe(false);
  });

  it('shares concurrent restoration requests and recognizes a guest', async () => {
    const first = session.restore();
    const second = session.restore();
    expect(first).toBe(second);
    http.expectOne('/api/auth/me').flush(errorBody('UNAUTHORIZED'), { status: 401, statusText: 'Unauthorized' });
    expect(await first).toEqual({ status: 'anonymous', reason: 'guest' });
    expect(await second).toEqual(session.state());
    expect(session.user()).toBeNull();
  });

  it('distinguishes an expired restored session from an ordinary guest', async () => {
    const result = session.restore();
    http.expectOne('/api/auth/me').flush(errorBody('SESSION_EXPIRED'), { status: 401, statusText: 'Unauthorized' });
    expect(await result).toEqual({ status: 'anonymous', reason: 'expired' });
  });

  it('does not treat a server failure as a guest and allows explicit restoration', async () => {
    const result = session.restore();
    http.expectOne('/api/auth/me').flush(errorBody('INTERNAL_SERVER_ERROR'), { status: 500, statusText: 'Server Error' });
    expect(await result).toMatchObject({ status: 'unavailable', error: { status: 500 } });
    expect(session.isAuthenticated()).toBe(false);
    await restoreUser();
    expect(session.user()).toEqual(user);
  });

  it('rejects a malformed restored user rather than granting authentication', async () => {
    const result = session.restore();
    http.expectOne('/api/auth/me').flush({ user: { ...user, role: 'OWNER' } });
    expect(await result).toMatchObject({ status: 'unavailable', error: { code: 'INVALID_RESPONSE' } });
    expect(session.user()).toBeNull();
  });

  it('authenticates only after successful login and uses the rotated CSRF token for logout', async () => {
    await restoreGuest();
    const login = session.login(credentials);
    expect(session.isAuthenticated()).toBe(false);
    bootstrapToken();
    const request = http.expectOne('/api/auth/login');
    expect(request.request.body).toEqual(credentials);
    request.flush({ user, csrfToken: rotated });
    expect(await login).toEqual(user);
    expect(session.isAuthenticated()).toBe(true);
    const logout = session.logout();
    const logoutRequest = http.expectOne('/api/auth/logout');
    expect(logoutRequest.request.headers.get(CSRF_HEADER)).toBe(rotated);
    logoutRequest.flush(null, { status: 204, statusText: 'No Content' });
    await logout;
    expect(session.state()).toEqual({ status: 'anonymous', reason: 'signed-out' });
    const nextLogin = session.login(credentials);
    bootstrapToken('c'.repeat(64));
    http.expectOne('/api/auth/login').flush({ user, csrfToken: rotated });
    await nextLogin;
  });

  it('keeps the guest state after invalid credentials', async () => {
    await restoreGuest();
    const result = session.login(credentials);
    const rejection = expect(result).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    bootstrapToken();
    http.expectOne('/api/auth/login').flush(errorBody('INVALID_CREDENTIALS'), { status: 401, statusText: 'Unauthorized' });
    await rejection;
    expect(session.state()).toEqual({ status: 'anonymous', reason: 'guest' });
    expect(session.busy()).toBe(false);
  });

  it('creates an account without authenticating or sending a second login request', async () => {
    await restoreGuest();
    const result = session.register(registration);
    bootstrapToken();
    const request = http.expectOne('/api/auth/register');
    expect(request.request.body).toEqual(registration);
    request.flush({ user }, { status: 201, statusText: 'Created' });
    expect(await result).toEqual(user);
    expect(session.isAuthenticated()).toBe(false);
    http.expectNone('/api/auth/login');
  });

  it('rejects a concurrent mutation while a login is in flight', async () => {
    await restoreGuest();
    const result = session.login(credentials);
    await expect(session.register(registration)).rejects.toMatchObject({ code: 'SESSION_OPERATION_IN_PROGRESS' });
    http.expectNone('/api/auth/register');
    bootstrapToken();
    http.expectOne('/api/auth/login').flush({ user, csrfToken: rotated });
    await result;
  });

  it('requires session restoration before issuing a login from an unknown state', async () => {
    await expect(session.login(credentials)).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
    http.expectNone(CSRF_URL);
    http.expectNone('/api/auth/login');
  });

  it('does not report a successful logout when its outcome is uncertain', async () => {
    await restoreGuest();
    await loginUser();
    const result = session.logout();
    const rejection = expect(result).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    http.expectOne('/api/auth/logout').flush(errorBody('INTERNAL_SERVER_ERROR'), { status: 500, statusText: 'Server Error' });
    await rejection;
    expect(session.state()).toMatchObject({ status: 'unavailable' });
    expect(session.isAuthenticated()).toBe(false);
    await restoreGuest();
  });

  it('handles a rejected protected read without retrying it', async () => {
    await restoreUser();
    const result = firstValueFrom(api.get('/api/appointments'));
    const rejection = expect(result).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    http.expectOne('/api/appointments').flush(errorBody('SESSION_EXPIRED'), { status: 401, statusText: 'Unauthorized' });
    await rejection;
    expect(session.state()).toEqual({ status: 'anonymous', reason: 'expired' });
    http.expectNone('/api/appointments');
    http.expectNone(CSRF_URL);
  });

  it('does not invalidate an authenticated session for an ordinary forbidden response', async () => {
    await restoreUser();
    const result = firstValueFrom(api.get('/api/admin/services'));
    const rejection = expect(result).rejects.toMatchObject({ code: 'FORBIDDEN' });
    http.expectOne('/api/admin/services').flush(errorBody('FORBIDDEN'), { status: 403, statusText: 'Forbidden' });
    await rejection;
    expect(session.user()).toEqual(user);
  });

  it('ignores an expired response from before a later successful session restoration', async () => {
    await restoreUser();
    const result = firstValueFrom(api.get('/api/appointments'));
    const rejection = expect(result).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    const obsolete = http.expectOne('/api/appointments');
    await restoreUser();
    obsolete.flush(errorBody('SESSION_EXPIRED'), { status: 401, statusText: 'Unauthorized' });
    await rejection;
    expect(session.user()).toEqual(user);
  });
});
