import { featureTestProviders } from '../api/feature-test-providers';
import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { App } from '../../app';
import { appConfig } from '../../app.config';
import type { PublicUser, UserRole } from '../api/api-contracts';
import { ApiClient } from '../api/api-client';
import { SessionStore } from '../session/session-store';
import { authenticatedDestination, safeReturnPath } from './access-navigation';

const user = (role: UserRole): PublicUser => ({ id: 'test-user', fullName: 'Test User', email: 'user@example.com', phone: '43999999999', role });
const error = (code: string) => ({ error: { code } });

describe('Workspace access', () => {
  let http: HttpTestingController;
  let router: Router;
  let fixture: ComponentFixture<App>;
  let root: HTMLElement;
  let session: SessionStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [App], providers: [...appConfig.providers, provideHttpClientTesting(), ...featureTestProviders, provideLocationMocks()] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    session = TestBed.inject(SessionStore);
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement;
    fixture.detectChanges();
  });
  afterEach(() => http.verify());

  async function settle() {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  function restore(role?: UserRole) {
    const req = http.expectOne('/api/auth/me');
    if (role) req.flush({ user: user(role) });
    else req.flush(error('UNAUTHORIZED'), { status: 401, statusText: 'Unauthorized' });
  }
  async function at(path: string, role?: UserRole) {
    restore(role);
    await router.navigateByUrl(path);
    await settle();
  }
  function expectLogin(returnUrl: string) {
    const tree = router.parseUrl(router.url);
    expect(tree.root.children['primary'].segments.map(segment => segment.path)).toEqual(['login']);
    expect(tree.queryParams['returnUrl']).toBe(returnUrl);
    expect(root.querySelector('app-application-layout')).toBeNull();
  }
  function navigationTo(path: string) {
    return firstValueFrom(router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd && router.parseUrl(event.urlAfterRedirects).root.children['primary']?.segments.map(s => s.path).join('/') === path)));
  }

  it('waits for a single pending session lookup on a direct customer URL', async () => {
    const navigation = router.navigateByUrl('/customer/booking');
    expect(root.querySelector('app-application-layout')).toBeNull();
    restore('CUSTOMER');
    await navigation;
    await settle();
    expect(router.url).toBe('/customer/booking');
    expect(root.querySelector('h1')?.textContent).toContain('Agendar horário');
    http.expectNone('/api/auth/me');
  });
  it('redirects a guest customer request to login with an internal return path', async () => {
    await at('/customer/booking');
    expectLogin('/customer/booking');
    expect(root.querySelector('form')).not.toBeNull();
  });
  it('preserves the booking destination on initial navigation from the browser address', async () => {
    TestBed.inject(Location).go('/customer/booking');
    const navigation = navigationTo('login');
    router.initialNavigation();
    restore();
    await navigation;
    await settle();
    expectLogin('/customer/booking');
  });
  it('preserves the recognized child path without restoring query parameters or fragments', async () => {
    await at('/customer/booking?source=home#details');
    expectLogin('/customer/booking');
  });
  it('preserves the recognized administrative child path with a decorated incoming address', async () => {
    await at('/admin/services?source=home#details');
    expectLogin('/admin/services');
  });
  it('redirects a guest administrative request to login', async () => {
    await at('/admin/services');
    expectLogin('/admin/services');
  });
  it('redirects a customer away from an administrative route', async () => {
    await at('/admin/business-hours', 'CUSTOMER');
    expect(router.url).toBe('/customer');
    expect(root.querySelector('h1')?.textContent).toContain('Meus agendamentos');
    expect(root.querySelector('a[href^="/admin"]')).toBeNull();
  });
  it('redirects an administrator away from a customer route', async () => {
    await at('/customer/booking', 'ADMIN');
    expect(router.url).toBe('/admin');
    expect(root.querySelector('h1')?.textContent).toContain('Agenda');
  });
  it('allows an administrator to navigate between authorized child pages', async () => {
    await at('/admin/business-hours', 'ADMIN');
    expect(router.url).toBe('/admin/business-hours');
    await router.navigateByUrl('/admin/blocked-periods');
    await settle();
    expect(router.url).toBe('/admin/blocked-periods');
    expect(root.querySelector('#main-navigation [aria-current="page"]')?.getAttribute('href')).toBe('/admin/blocked-periods');
    http.expectNone('/api/auth/me');
  });
  it('redirects an authenticated administrator away from login to their own workspace', async () => {
    await at('/login', 'ADMIN');
    expect(router.url).toBe('/admin');
    expect(root.querySelector('form')).toBeNull();
  });
  it('redirects an authenticated customer away from registration to a permitted return path', async () => {
    await at('/register?returnUrl=%2Fcustomer%2Fbooking', 'CUSTOMER');
    expect(router.url).toBe('/customer/booking');
  });
  it('rejects cross-role return paths', async () => {
    await at('/login?returnUrl=%2Fadmin%2Fservices', 'CUSTOMER');
    expect(router.url).toBe('/customer');
  });
  it('rejects an external return path', async () => {
    await at('/login?returnUrl=https%3A%2F%2Fexample.com', 'ADMIN');
    expect(router.url).toBe('/admin');
  });
  it('preserves the unavailable state and permits explicit recovery from a protected URL', async () => {
    http.expectOne('/api/auth/me').flush(error('INTERNAL_SERVER_ERROR'), { status: 500, statusText: 'Server Error' });
    await router.navigateByUrl('/admin/services');
    await settle();
    expectLogin('/admin/services');
    expect(session.state().status).toBe('unavailable');
    expect(root.querySelector('form')).toBeNull();
    const navigation = navigationTo('admin/services');
    root.querySelector<HTMLButtonElement>('.auth-panel > button')!.click();
    http.expectOne('/api/auth/me').flush({ user: user('ADMIN') });
    await settle();
    await navigation;
    await settle();
    expect(router.url).toBe('/admin/services');
  });
  it('redirects a currently open protected page on a real normalized session-expiry response', async () => {
    await at('/customer/booking', 'CUSTOMER');
    const navigation = navigationTo('login');
    const result = firstValueFrom(TestBed.inject(ApiClient).get('/api/appointments'));
    const rejection = expect(result).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    http.expectOne('/api/appointments').flush(error('SESSION_EXPIRED'), { status: 401, statusText: 'Unauthorized' });
    await rejection;
    await settle();
    await navigation;
    await settle();
    expectLogin('/customer/booking');
    expect(root.querySelector('.auth-panel [role="status"]')?.textContent).toContain('Sua sessão expirou');
  });
  it('returns to the public home on logout from an active protected workspace', async () => {
    await at('/customer', 'CUSTOMER');
    const navigation = firstValueFrom(router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd && event.urlAfterRedirects === '/')));
    const logout = session.logout();
    http.expectOne('/api/security/csrf-token').flush({ csrfToken: 'a'.repeat(64) });
    http.expectOne('/api/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await logout;
    await settle();
    await navigation;
    await settle();
    expect(router.url).toBe('/');
    expect(session.isAuthenticated()).toBe(false);
    expect(root.querySelector('#main-navigation button')?.textContent?.trim()).toBe('Entrar');
    await router.navigateByUrl('/customer');
    await settle();
    expectLogin('/customer');
  });
  it('allows the public page while signed in with a safe link back to the workspace', async () => {
    await at('/', 'ADMIN');
    expect(root.querySelector('#main-navigation a')?.getAttribute('href')).toBe('/admin');
    expect(root.querySelector('#mobile-navigation a[href="/admin"]')).not.toBeNull();
    expect(root.querySelector('#main-navigation button')).toBeNull();
  });
});

describe('Return destinations', () => {
  it('accepts only known workspace routes and rejects URL-like or decorated values', () => {
    expect(safeReturnPath('/customer/booking')).toBe('/customer/booking');
    for (const value of [null, '', '/', '//example.com', 'https://example.com', '/login', '/dev/admin', '/admin/unknown', '/admin?next=external', '/admin#fragment', '/admin;next=x', '/%61dmin', '/admin/']) {
      expect(safeReturnPath(value)).toBeUndefined();
    }
  });
  it('restricts valid return paths to the authenticated role', () => {
    expect(authenticatedDestination('ADMIN', '/admin/services')).toBe('/admin/services');
    expect(authenticatedDestination('ADMIN', '/customer')).toBe('/admin');
    expect(authenticatedDestination('CUSTOMER', '/admin')).toBe('/customer');
    expect(authenticatedDestination('CUSTOMER', '//example.com')).toBe('/customer');
  });
});
