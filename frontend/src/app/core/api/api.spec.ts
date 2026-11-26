import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors, withNoXsrfProtection } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AdminApi } from './admin-api';
import { ApiClient } from './api-client';
import { ApiError, normalizeApiError, validationMessage } from './api-error';
import { apiInterceptor } from './api.interceptor';
import { AuthApi } from './auth-api';
import { ClinicApi } from './clinic-api';
import { CSRF_HEADER, CSRF_URL, CsrfTokenService } from './csrf-token.service';
import { SchedulingApi } from './scheduling-api';

const firstToken = 'a'.repeat(64);
const nextToken = 'b'.repeat(64);
const user = { id: 'user-id', fullName: 'Example Customer', email: 'customer@example.com', phone: '43999999999', role: 'CUSTOMER' as const };
const credentials = { email: user.email, password: 'Example passphrase' };
const booking = { serviceId: 'service-id', startsAt: '2026-12-10T11:00:00.000Z' };
const backendError = (code: string) => ({ error: { code, message: 'Private server message' } });

describe('API infrastructure', () => {
  let http: HttpTestingController;
  let client: ApiClient;
  let auth: AuthApi;
  let scheduling: SchedulingApi;
  let admin: AdminApi;
  let clinic: ClinicApi;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withNoXsrfProtection(), withInterceptors([apiInterceptor])),
      provideHttpClientTesting(),
    ] });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(ApiClient);
    auth = TestBed.inject(AuthApi);
    scheduling = TestBed.inject(SchedulingApi);
    admin = TestBed.inject(AdminApi);
    clinic = TestBed.inject(ClinicApi);
  });
  afterEach(() => http.verify());

  function issueToken(token = firstToken): void {
    const request = http.expectOne(CSRF_URL);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.has(CSRF_HEADER)).toBe(false);
    request.flush({ csrfToken: token });
  }

  it('uses relative public API paths and does not request CSRF on reads', async () => {
    const result = firstValueFrom(clinic.services());
    const request = http.expectOne('/api/services');
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.has(CSRF_HEADER)).toBe(false);
    http.expectNone(CSRF_URL);
    request.flush({ services: [] });
    expect(await result).toEqual({ services: [] });
  });

  it('treats HEAD and OPTIONS as safe methods', async () => {
    const raw = TestBed.inject(HttpClient);
    const head = firstValueFrom(raw.head('/api/health'));
    const options = firstValueFrom(raw.options('/api/health'));
    for (const method of ['HEAD', 'OPTIONS']) {
      const req = http.expectOne(r => r.url === '/api/health' && r.method === method);
      expect(req.request.headers.has(CSRF_HEADER)).toBe(false);
      req.flush(null);
    }
    http.expectNone(CSRF_URL);
    await Promise.all([head, options]);
  });

  it('does not attach credentials or a token to unrelated HTTP requests', async () => {
    const raw = TestBed.inject(HttpClient);
    const result = firstValueFrom(raw.post('https://example.test/api/appointments', {}));
    const req = http.expectOne('https://example.test/api/appointments');
    expect(req.request.withCredentials).toBe(false);
    expect(req.request.headers.has(CSRF_HEADER)).toBe(false);
    http.expectNone(CSRF_URL);
    req.flush({});
    await result;
  });

  it('gets a token lazily and sends it with the first mutation', async () => {
    const call = scheduling.createAppointment(booking);
    http.expectNone(CSRF_URL);
    const result = firstValueFrom(call);
    http.expectNone('/api/appointments');
    issueToken();
    const req = http.expectOne('/api/appointments');
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get(CSRF_HEADER)).toBe(firstToken);
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual(booking);
    req.flush({ appointment: {} }, { status: 201, statusText: 'Created' });
    await result;
  });

  it('shares one bootstrap request across concurrent writes and reuses its token', async () => {
    const a = firstValueFrom(scheduling.createAppointment(booking));
    const b = firstValueFrom(scheduling.cancelAppointment('id'));
    issueToken();
    const create = http.expectOne('/api/appointments');
    const cancel = http.expectOne('/api/appointments/id/cancel');
    expect(create.request.headers.get(CSRF_HEADER)).toBe(firstToken);
    expect(cancel.request.headers.get(CSRF_HEADER)).toBe(firstToken);
    expect(cancel.request.method).toBe('PATCH');
    expect(cancel.request.body).toEqual({});
    create.flush({ appointment: {} });
    cancel.flush({ appointment: {} });
    await Promise.all([a, b]);
    const c = firstValueFrom(admin.updateService('id', { isActive: false }));
    http.expectNone(CSRF_URL);
    const update = http.expectOne('/api/admin/services/id');
    expect(update.request.headers.get(CSRF_HEADER)).toBe(firstToken);
    update.flush({ service: {} });
    await c;
  });

  it('replaces the token after successful login and clears it after logout', async () => {
    const login = firstValueFrom(auth.login(credentials));
    issueToken();
    const req = http.expectOne('/api/auth/login');
    expect(req.request.headers.get(CSRF_HEADER)).toBe(firstToken);
    expect(req.request.body).toEqual(credentials);
    req.flush({ user, csrfToken: nextToken });
    expect((await login).user).toEqual(user);
    const logout = firstValueFrom(auth.logout());
    http.expectNone(CSRF_URL);
    const logoutReq = http.expectOne('/api/auth/logout');
    expect(logoutReq.request.headers.get(CSRF_HEADER)).toBe(nextToken);
    logoutReq.flush(null, { status: 204, statusText: 'No Content' });
    await logout;
    const register = firstValueFrom(auth.register({ ...credentials, fullName: user.fullName, phone: user.phone }));
    issueToken();
    const registerReq = http.expectOne('/api/auth/register');
    expect(registerReq.request.headers.get(CSRF_HEADER)).toBe(firstToken);
    registerReq.flush({ user }, { status: 201, statusText: 'Created' });
    await register;
  });

  it('preserves the token after invalid credentials', async () => {
    const login = firstValueFrom(auth.login(credentials));
    const assertion = expect(login).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', status: 401 });
    issueToken();
    http.expectOne('/api/auth/login').flush(backendError('INVALID_CREDENTIALS'), { status: 401, statusText: 'Unauthorized' });
    await assertion;
    const retry = firstValueFrom(auth.login(credentials));
    http.expectNone(CSRF_URL);
    const req = http.expectOne('/api/auth/login');
    expect(req.request.headers.get(CSRF_HEADER)).toBe(firstToken);
    req.flush({ user, csrfToken: nextToken });
    await retry;
  });

  it('invalidates a rejected CSRF token but never automatically replays a write', async () => {
    const call = firstValueFrom(scheduling.createAppointment(booking));
    const assertion = expect(call).rejects.toMatchObject({ code: 'INVALID_CSRF_TOKEN', status: 403 });
    issueToken();
    http.expectOne('/api/appointments').flush(backendError('INVALID_CSRF_TOKEN'), { status: 403, statusText: 'Forbidden' });
    await assertion;
    http.expectNone('/api/appointments');
    http.expectNone(CSRF_URL);
    const retry = firstValueFrom(scheduling.createAppointment(booking));
    issueToken(nextToken);
    const req = http.expectOne('/api/appointments');
    expect(req.request.headers.get(CSRF_HEADER)).toBe(nextToken);
    req.flush({ appointment: {} });
    await retry;
  });

  it('invalidates the token on session expiration from a safe request', async () => {
    TestBed.inject(CsrfTokenService).replace(firstToken);
    const call = firstValueFrom(auth.me());
    const assertion = expect(call).rejects.toMatchObject({ code: 'SESSION_EXPIRED', status: 401 });
    http.expectOne('/api/auth/me').flush(backendError('SESSION_EXPIRED'), { status: 401, statusText: 'Unauthorized' });
    await assertion;
    const login = firstValueFrom(auth.login(credentials));
    issueToken(nextToken);
    http.expectOne('/api/auth/login').flush({ user, csrfToken: firstToken });
    await login;
  });

  it('does not send the mutation if token acquisition fails and permits a later attempt', async () => {
    const call = firstValueFrom(auth.login(credentials));
    const assertion = expect(call).rejects.toMatchObject({ code: 'CSRF_RATE_LIMIT_EXCEEDED', status: 429 });
    http.expectOne(CSRF_URL).flush(backendError('CSRF_RATE_LIMIT_EXCEEDED'), { status: 429, statusText: 'Too Many Requests' });
    await assertion;
    http.expectNone('/api/auth/login');
    const retry = firstValueFrom(auth.login(credentials));
    issueToken();
    http.expectOne('/api/auth/login').flush({ user, csrfToken: nextToken });
    await retry;
  });

  it('rejects malformed CSRF responses before sending a mutation', async () => {
    const call = firstValueFrom(auth.login(credentials));
    const assertion = expect(call).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    http.expectOne(CSRF_URL).flush({ csrfToken: 'invalid' });
    await assertion;
    http.expectNone('/api/auth/login');
  });

  it('clears a stale token when a successful login response lacks the new token', async () => {
    TestBed.inject(CsrfTokenService).replace(firstToken);
    const call = firstValueFrom(auth.login(credentials));
    const assertion = expect(call).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    http.expectOne('/api/auth/login').flush({ user });
    await assertion;
    const token = firstValueFrom(TestBed.inject(CsrfTokenService).getToken());
    issueToken(nextToken);
    expect(await token).toBe(nextToken);
  });

  it('prevents an obsolete bootstrap response from overwriting a newer session token', async () => {
    const csrf = TestBed.inject(CsrfTokenService);
    const call = firstValueFrom(csrf.getToken());
    const assertion = expect(call).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
    const req = http.expectOne(CSRF_URL);
    csrf.replace(nextToken);
    req.flush({ csrfToken: firstToken });
    await assertion;
    expect(await firstValueFrom(csrf.getToken())).toBe(nextToken);
    http.expectNone(CSRF_URL);
  });

  it('encodes query parameters and omits undefined filters', async () => {
    const call = firstValueFrom(admin.appointments({ date: '2026-12-10', page: 2, limit: 20, status: undefined }));
    const req = http.expectOne(r => r.url === '/api/admin/appointments');
    expect(req.request.params.get('date')).toBe('2026-12-10');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('20');
    expect(req.request.params.has('status')).toBe(false);
    const response = { appointments: [], pagination: { page: 2, limit: 20, total: 0, totalPages: 0 } };
    req.flush(response);
    expect(await call).toEqual(response);
  });

  it('uses the availability query contract and preserves timestamp strings', async () => {
    const query = { serviceId: 'service-id', date: '2026-12-10' };
    const call = firstValueFrom(scheduling.availability(query));
    const req = http.expectOne(r => r.url === '/api/availability');
    expect(req.request.params.get('serviceId')).toBe(query.serviceId);
    expect(req.request.params.get('date')).toBe(query.date);
    const response = { ...query, timezone: 'America/Sao_Paulo', durationMinutes: 60, slotIntervalMinutes: 15, slots: [{ startsAt: booking.startsAt, endsAt: '2026-12-10T12:00:00.000Z' }] };
    req.flush(response);
    expect(await call).toEqual(response);
  });

  it('uses the admin status update path and body', async () => {
    TestBed.inject(CsrfTokenService).replace(firstToken);
    const call = firstValueFrom(admin.updateAppointmentStatus('id', 'CONFIRMED'));
    const req = http.expectOne('/api/admin/appointments/id/status');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'CONFIRMED' });
    expect(req.request.headers.get(CSRF_HEADER)).toBe(firstToken);
    req.flush({ appointment: {} });
    await call;
  });

  it('normalizes validation errors without exposing server messages', async () => {
    const call = firstValueFrom(client.get('/api/health'));
    const assertion = expect(call).rejects.toMatchObject({ name: 'ApiError', status: 400, code: 'VALIDATION_ERROR', message: 'Confira os dados informados e tente novamente.', details: [{ field: 'email', code: 'INVALID_EMAIL' }] });
    http.expectOne('/api/health').flush({ error: { code: 'VALIDATION_ERROR', message: 'Private database error', details: [{ field: 'email', code: 'INVALID_EMAIL', message: 'Private' }, null, { field: 1 }] } }, { status: 400, statusText: 'Bad Request' });
    await assertion;
    expect(validationMessage('INVALID_EMAIL')).toBe('Informe um e-mail válido.');
    expect(validationMessage('unexpected')).toBe('Confira este campo.');
  });

  it('maps a lost connection without automatically retrying', async () => {
    const call = firstValueFrom(clinic.health());
    const assertion = expect(call).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
    http.expectOne('/api/health').error(new ProgressEvent('error'));
    await assertion;
    http.expectNone('/api/health');
  });

  it('maps a proxy HTML failure to a safe message', () => {
    const error = normalizeApiError(new HttpErrorResponse({ status: 503, error: '<html>private error</html>' }));
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('SERVICE_UNAVAILABLE');
    expect(error.message).not.toContain('html');
  });

  it('maps malformed JSON on a successful HTTP status to an invalid response', () => {
    expect(normalizeApiError(new HttpErrorResponse({ status: 200, error: 'invalid JSON' })).code).toBe('INVALID_RESPONSE');
  });

  it('does not expose unknown server codes as UI messages', () => {
    const error = normalizeApiError(new HttpErrorResponse({ status: 500, error: backendError('constructor') }));
    expect(error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(error.message).toBe('Ocorreu um erro no servidor. Tente novamente mais tarde.');
  });
});
