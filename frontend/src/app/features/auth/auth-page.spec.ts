import { featureTestProviders } from '../../core/api/feature-test-providers';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { AuthPage } from './auth-page';
import { App } from '../../app';
import { appConfig } from '../../app.config';
import type { PublicUser } from '../../core/api/api-contracts';
import { CSRF_HEADER, CSRF_URL } from '../../core/api/csrf-token.service';
import { SessionStore } from '../../core/session/session-store';

const user: PublicUser = { id: 'customer-id', fullName: 'Example Customer', email: 'customer@example.com', phone: '43999999999', role: 'CUSTOMER' };
const password = ' Example passphrase ';
const token = 'a'.repeat(64);
const rotated = 'b'.repeat(64);
const errorBody = (code: string) => ({ error: { code, message: 'Private server message' } });

describe('Authentication UI', () => {
  let fixture: ComponentFixture<App>;
  let root: HTMLElement;
  let http: HttpTestingController;
  let router: Router;
  let session: SessionStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [App], providers: [...appConfig.providers, provideHttpClientTesting(), ...featureTestProviders] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    session = TestBed.inject(SessionStore);
  });
  afterEach(() => http.verify());

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function renderAt(path: string, state: 'guest' | 'user' | 'unavailable' | 'expired' = 'guest'): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement;
    fixture.detectChanges();
    const req = http.expectOne('/api/auth/me');
    if (state === 'user') req.flush({ user });
    else if (state === 'unavailable') req.flush(errorBody('INTERNAL_SERVER_ERROR'), { status: 500, statusText: 'Server Error' });
    else req.flush(errorBody(state === 'expired' ? 'SESSION_EXPIRED' : 'UNAUTHORIZED'), { status: 401, statusText: 'Unauthorized' });
    await router.navigateByUrl(path);
    await settle();
  }
  function fill(name: string, value: string): void {
    const input = root.querySelector<HTMLInputElement>(`#auth-${name}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }
  function fillLogin(): void { fill('email', user.email); fill('password', password); }
  function fillRegistration(confirmation = password): void {
    fillLogin(); fill('fullName', user.fullName); fill('phone', '(43) 99999-9999'); fill('confirmPassword', confirmation);
  }
  function submit(): Promise<void> {
    // Observe the actual template-triggered operation. HttpTestingController.flush()
    // finishes the HTTP response, not the async continuations in SessionStore/AuthPage.
    const page: AuthPage = fixture.debugElement.query(By.directive(AuthPage)).componentInstance;
    const submitSpy = vi.spyOn(page, 'submit');
    try {
      root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
      expect(submitSpy).toHaveBeenCalledTimes(1);
      const result = submitSpy.mock.results[0];
      if (result.type !== 'return') throw new Error('Form submission did not return a promise.');
      return result.value;
    } finally {
      submitSpy.mockRestore();
    }
  }
  function bootstrap(): void { http.expectOne(CSRF_URL).flush({ csrfToken: token }); }

  it('renders a dedicated login panel and an explicit link to the home page', async () => {
    await renderAt('/login');
    expect(root.querySelectorAll('main')).toHaveLength(1);
    expect(root.querySelector('header')).toBeNull();
    expect(root.querySelector('.identity img')?.getAttribute('src')).toBe('brand/rosangela-noda-auth.png');
    expect(root.querySelector('.identity img')?.getAttribute('alt')).toBe('Rosangela Noda — Podologia');
    expect(root.querySelector('.identity-descriptor')).toBeNull();
    expect(root.querySelector('app-back-link a')?.getAttribute('href')).toBe('/');
    expect(root.querySelector('app-back-link a')?.getAttribute('aria-label')).toBe('Voltar ao início');
    expect(root.querySelector('#auth-password')?.getAttribute('autocomplete')).toBe('current-password');
    root.querySelector<HTMLAnchorElement>('app-back-link a')!.click();
    await settle();
    expect(router.url).toBe('/');
  });
  it('links registration back to login without relying on browser history', async () => {
    await renderAt('/register');
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Criar conta');
    expect(root.querySelector('.identity img')?.getAttribute('src')).toBe('brand/rosangela-noda-auth.png');
    expect(root.querySelectorAll('form input')).toHaveLength(5);
    root.querySelector<HTMLAnchorElement>('app-back-link a')!.click();
    await settle();
    expect(router.url).toBe('/login');
  });
  it('provides an accessible password visibility toggle without submitting', async () => {
    await renderAt('/login');
    fill('password', password);
    const toggle = root.querySelector<HTMLButtonElement>('.password-toggle')!;
    const input = root.querySelector<HTMLInputElement>('#auth-password')!;
    expect(input.type).toBe('password');
    toggle.click(); fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(input.value).toBe(password);
    toggle.click(); fixture.detectChanges();
    expect(input.type).toBe('password');
    http.expectNone(CSRF_URL);
  });
  it('rejects missing login fields locally without requesting CSRF', async () => {
    await renderAt('/login'); await submit();
    fixture.detectChanges();
    expect(root.querySelectorAll('input[aria-invalid="true"]')).toHaveLength(2);
    http.expectNone(CSRF_URL);
  });
  it('rejects mismatched or short registration passwords locally', async () => {
    await renderAt('/register'); fillRegistration('different password'); await submit();
    fixture.detectChanges();
    expect(root.querySelector('#auth-confirmPassword')?.getAttribute('aria-invalid')).toBe('true');
    fill('password', 'short'); fill('confirmPassword', 'short'); await submit();
    fixture.detectChanges();
    expect(root.querySelector('#auth-password')?.getAttribute('aria-invalid')).toBe('true');
    http.expectNone(CSRF_URL);
  });
  it('logs in with CSRF, preserves password whitespace and returns to the customer workspace', async () => {
    await renderAt('/login'); fillLogin(); const submission = submit();
    expect(root.querySelector('button[type="submit"]')?.getAttribute('aria-busy')).toBe('true');
    bootstrap();
    const req = http.expectOne('/api/auth/login');
    expect(req.request.body).toEqual({ email: user.email, password });
    expect(req.request.headers.get(CSRF_HEADER)).toBe(token);
    // Login redirects through a signal effect, so subscribe before releasing the response.
    const navigation = firstValueFrom(router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd && event.urlAfterRedirects === '/customer'),
    ));
    req.flush({ user, csrfToken: rotated });
    await submission;
    await settle();
    await navigation;
    await settle();
    expect(session.isAuthenticated()).toBe(true);
    expect(router.url).toBe('/customer');
    expect(root.querySelector('.menu-toggle')?.getAttribute('aria-label')).toBe('Abrir menu da conta');
  });
  it('returns a newly authenticated user to the permitted requested workspace page', async () => {
    await renderAt('/login?returnUrl=%2Fcustomer%2Fbooking');
    fillLogin(); const submission = submit(); bootstrap();
    const navigation = firstValueFrom(router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd && event.urlAfterRedirects === '/customer/booking'),
    ));
    http.expectOne('/api/auth/login').flush({ user, csrfToken: rotated });
    await submission;
    await settle();
    await navigation;
    await settle();
    expect(router.url).toBe('/customer/booking');
  });
  it('returns to booking after a guest is redirected from the protected child route', async () => {
    await renderAt('/customer/booking');
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/customer/booking');
    fillLogin(); const submission = submit(); bootstrap();
    const navigation = firstValueFrom(router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    ));
    http.expectOne('/api/auth/login').flush({ user, csrfToken: rotated });
    await submission;
    await settle();
    await navigation;
    await settle();
    expect(router.url).toBe('/customer/booking');
  });
  it('preserves a permitted return path when registration creates an account', async () => {
    await renderAt('/register?returnUrl=%2Fcustomer%2Fbooking');
    fillRegistration(); const submission = submit(); bootstrap();
    http.expectOne('/api/auth/register').flush({ user }, { status: 201, statusText: 'Created' });
    await submission;
    await settle();
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/customer/booking');
    expect(root.querySelector('h1')?.textContent).toBe('Entrar');
    expect(session.isAuthenticated()).toBe(false);
  });
  it('displays safe invalid-credential errors without redirecting', async () => {
    await renderAt('/login'); fillLogin(); const submission = submit(); bootstrap();
    http.expectOne('/api/auth/login').flush(errorBody('INVALID_CREDENTIALS'), { status: 401, statusText: 'Unauthorized' });
    await submission;
    await settle();
    expect(router.url).toBe('/login');
    expect(root.querySelector('.form-error')?.textContent).toContain('E-mail ou senha incorretos');
    expect(root.textContent).not.toContain('Private server message');
  });
  it('creates an account without sending the confirmation or authenticating', async () => {
    await renderAt('/register'); fillRegistration(); const submission = submit(); bootstrap();
    const req = http.expectOne('/api/auth/register');
    expect(req.request.body).toEqual({ fullName: user.fullName, email: user.email, phone: '(43) 99999-9999', password });
    req.flush({ user }, { status: 201, statusText: 'Created' });
    await submission;
    await settle();
    expect(router.url).toBe('/login');
    expect(session.isAuthenticated()).toBe(false);
    expect(root.querySelector('app-toast [role="status"]')?.textContent).toContain('Conta criada');
    http.expectNone('/api/auth/login');
  });
  it('maps duplicate email errors to the email field', async () => {
    await renderAt('/register'); fillRegistration(); const submission = submit(); bootstrap();
    http.expectOne('/api/auth/register').flush(errorBody('EMAIL_ALREADY_EXISTS'), { status: 409, statusText: 'Conflict' });
    await submission;
    await settle();
    expect(root.querySelector('#auth-email')?.getAttribute('aria-invalid')).toBe('true');
    expect(root.querySelector('#auth-email-error')?.textContent).toContain('Já existe uma conta');
  });
  it('blocks credentials when session restoration fails and allows an explicit retry', async () => {
    await renderAt('/login', 'unavailable');
    expect(root.querySelector('form')).toBeNull();
    root.querySelector<HTMLButtonElement>('.auth-panel > button')!.click();
    http.expectOne('/api/auth/me').flush(errorBody('UNAUTHORIZED'), { status: 401, statusText: 'Unauthorized' });
    await settle();
    expect(root.querySelector('form')).not.toBeNull();
  });
  it('shows a session-expiry message when the initial lookup expires', async () => {
    await renderAt('/login', 'expired');
    expect(root.querySelector('.auth-panel [role="status"]')?.textContent).toContain('Sua sessão expirou');
  });
  it('redirects an already authenticated visitor away from login', async () => {
    await renderAt('/login', 'user');
    expect(router.url).toBe('/customer');
    expect(root.querySelector('form')).toBeNull();
  });
  it('allows an authenticated user to view account information and sign out', async () => {
    await renderAt('/', 'user');
    const dialog = root.querySelector<HTMLDialogElement>('#mobile-navigation')!;
    if (typeof dialog.showModal !== 'function') { dialog.showModal = () => dialog.setAttribute('open', ''); dialog.close = () => dialog.removeAttribute('open'); }
    root.querySelector<HTMLButtonElement>('.menu-toggle')!.click(); fixture.detectChanges();
    expect(dialog.querySelector('nav .account-summary')).toBeNull();
    expect(dialog.querySelector('.account-summary a, .account-summary button')).toBeNull();
    expect(dialog.querySelector('.account-summary .account-name')?.textContent).toContain(user.fullName);
    expect(dialog.querySelector('.account-summary')?.textContent).toContain(user.email);
    expect(dialog.querySelector('.account-summary')?.textContent).toContain('(43) 9 9999-9999');
    expect(dialog.querySelectorAll('.account-summary svg[aria-hidden="true"]')).toHaveLength(2);
    expect(session.user()?.phone).toBe(user.phone);
    const logout = Array.from(dialog.querySelectorAll<HTMLButtonElement>('.mobile-navigation button')).find(button => button.textContent?.trim() === 'Sair da conta')!;
    logout.click(); fixture.detectChanges(); bootstrap();
    http.expectOne('/api/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(session.isAuthenticated()).toBe(false);
    expect(root.querySelector('#main-navigation button')?.textContent?.trim()).toBe('Entrar');
    expect(dialog.querySelector('.account-summary')).toBeNull();
  });
});
