import { of } from 'rxjs';
import { ClinicApi } from '../../core/api/clinic-api';
import { featureTestProviders } from '../../core/api/feature-test-providers';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { App } from '../../app';
import { appConfig } from '../../app.config';
import type { PublicUser, UserRole } from '../../core/api/api-contracts';
import { ToastService } from '../../shared/components/toast/toast';

async function renderAt(path: string, role?: UserRole) {
  const fixture = TestBed.createComponent(App);
  fixture.detectChanges();
  const request = TestBed.inject(HttpTestingController).expectOne('/api/auth/me');
  if (role) {
    const user: PublicUser = { id: 'user-id', fullName: 'Test User', email: 'user@example.com', phone: '43999999999', role };
    request.flush({ user });
  } else request.flush({ error: { code: 'UNAUTHORIZED' } }, { status: 401, statusText: 'Unauthorized' });
  await TestBed.inject(Router).navigateByUrl(path);
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

function navLinks(root: HTMLElement): HTMLAnchorElement[] {
  return Array.from(root.querySelectorAll<HTMLAnchorElement>('#main-navigation a'));
}

describe('ApplicationLayout', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [App], providers: [...appConfig.providers, provideHttpClientTesting(), ...featureTestProviders, { provide: ClinicApi, useValue: { services: () => of({ services: [{ id: 'service-1', name: 'Consulta', price: '120.00', durationMinutes: 60, description: null, isActive: true, createdAt: '', updatedAt: '' }] }) } }] }).compileComponents();
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('renders the public navigation with a single main landmark', async () => {
    const fixture = await renderAt('/');
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('main')).toHaveLength(1);
    expect(root.querySelector('.brand img')?.getAttribute('src')).toBe('brand/rosangela-noda-wordmark.png');
    expect(root.querySelector('.brand img')?.getAttribute('alt')).toBe('Rosangela Noda — Podologia');
    expect(navLinks(root)).toHaveLength(0);
    expect(root.querySelector('#main-navigation button')?.textContent?.trim()).toBe('Entrar');
    expect(Array.from(root.querySelectorAll('#mobile-navigation nav a')).map(link => link.getAttribute('href'))).toEqual(['/#inicio', '/#servicos', '/#sobre']);
    expect(root.querySelector('#mobile-navigation nav button')?.textContent?.trim()).toBe('Entrar');
    expect(root.querySelector('header nav')?.getAttribute('aria-label')).toBe('Navegação principal');
    expect(root.querySelector('app-toast')).not.toBeNull();
  });

  it('omits the public services menu link after a successful empty catalogue', async () => {
    vi.spyOn(TestBed.inject(ClinicApi), 'services').mockReturnValue(of({ services: [] }));
    const fixture = await renderAt('/');
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('section#servicos')).toBeNull();
    expect(root.querySelector('nav a[href="/#servicos"]')).toBeNull();
    expect(root.querySelector('#sobre')).not.toBeNull();
  });

  // DOM test environments may not implement the native dialog top layer.
  // Stub only the missing platform methods; real modal behavior is browser-validated.
  function mobileDialog(root: HTMLElement): HTMLDialogElement {
    const dialog = root.querySelector<HTMLDialogElement>('#mobile-navigation')!;
    if (typeof dialog.showModal !== 'function') {
      dialog.showModal = () => dialog.setAttribute('open', '');
      dialog.close = () => dialog.removeAttribute('open');
    }
    return dialog;
  }

  it('opens a native modal and closes it with the separate close button', async () => {
    const fixture = await renderAt('/');
    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector<HTMLButtonElement>('.menu-toggle')!;
    const dialog = mobileDialog(root);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-controls')).toBe(dialog.id);
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    button.click();
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    dialog.querySelector<HTMLButtonElement>('.menu-close')!.click();
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes the menu on native cancel and restores focus to its trigger', async () => {
    const fixture = await renderAt('/');
    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector<HTMLButtonElement>('.menu-toggle')!;
    const dialog = mobileDialog(root);
    button.style.display = 'inline-flex';
    button.click();
    fixture.detectChanges();
    const close = dialog.querySelector<HTMLButtonElement>('.menu-close')!;
    expect(document.activeElement).toBe(close);
    const event = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(event);
    fixture.detectChanges();
    expect(event.defaultPrevented).toBe(true);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('closes from the backdrop but not from a click inside the panel', async () => {
    const fixture = await renderAt('/');
    const root = fixture.nativeElement as HTMLElement;
    const dialog = mobileDialog(root);
    root.querySelector<HTMLButtonElement>('.menu-toggle')!.click();
    fixture.detectChanges();
    dialog.querySelector<HTMLElement>('.menu-panel')!.click();
    expect(dialog.open).toBe(true);
    dialog.click();
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
  });

  it('closes the modal on a viewport resize', async () => {
    const fixture = await renderAt('/');
    const root = fixture.nativeElement as HTMLElement;
    const dialog = mobileDialog(root);
    root.querySelector<HTMLButtonElement>('.menu-toggle')!.click();
    fixture.detectChanges();
    window.dispatchEvent(new Event('resize'));
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
  });

  it('navigates to an institutional section without marking it active and closes the menu', async () => {
    const fixture = await renderAt('/');
    const root = fixture.nativeElement as HTMLElement;
    const dialog = mobileDialog(root);
    root.querySelector<HTMLButtonElement>('.menu-toggle')!.click();
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/#servicos');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('#servicos h2')?.textContent).toBe('Procedimentos');
    expect(TestBed.inject(Router).url).toBe('/#servicos');
    expect(root.querySelector('#mobile-navigation nav a.is-active')).toBeNull();
    expect(root.querySelector('#mobile-navigation nav a[aria-current]')).toBeNull();
    expect(root.querySelector('.menu-toggle')?.getAttribute('aria-expanded')).toBe('false');
    expect(dialog.open).toBe(false);
  });

  it('navigates through the public mobile section links without persistent selection', async () => {
    const fixture = await renderAt('/');
    const root = fixture.nativeElement as HTMLElement;
    const dialog = mobileDialog(root);
    for (const fragment of ['inicio', 'servicos', 'sobre']) {
      root.querySelector<HTMLButtonElement>('.menu-toggle')!.click();
      fixture.detectChanges();
      dialog.querySelector<HTMLAnchorElement>(`nav a[href="/#${fragment}"]`)!.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(TestBed.inject(Router).url).toBe(`/#${fragment}`);
      expect(root.querySelector(`#${fragment}`)).not.toBeNull();
      expect(dialog.open).toBe(false);
      expect(dialog.querySelector('nav a.is-active, nav a[aria-current]')).toBeNull();
    }
  });

  it('navigates to login from the desktop primary action', async () => {
    const fixture = await renderAt('/');
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('#main-navigation button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(root.querySelector('h1')?.textContent).toBe('Entrar');
  });

  it('closes mobile navigation before navigating to login', async () => {
    const fixture = await renderAt('/');
    const root = fixture.nativeElement as HTMLElement;
    const dialog = mobileDialog(root);
    root.querySelector<HTMLButtonElement>('.menu-toggle')!.click();
    fixture.detectChanges();
    dialog.querySelector<HTMLButtonElement>('nav button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(root.querySelector('h1')?.textContent).toBe('Entrar');
  });

  it('redirects legacy institutional routes to the landing sections', async () => {
    const fixture = await renderAt('/services');
    const root = fixture.nativeElement as HTMLElement;
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/#servicos');
    expect(root.querySelector('#servicos')).not.toBeNull();
    await router.navigateByUrl('/about');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(router.url).toBe('/#sobre');
    expect(root.querySelector('#sobre')).not.toBeNull();
  });

  it('gives the snackbar priority over the floating development indicator', async () => {
    const fixture = await renderAt('/customer', 'CUSTOMER');
    const root = fixture.nativeElement as HTMLElement;
    const preview = root.querySelector<HTMLElement>('.preview-note')!;
    const toast = TestBed.inject(ToastService);
    expect(preview.hidden).toBe(false);
    toast.show('Mensagem de teste', 'success');
    fixture.detectChanges();
    expect(preview.hidden).toBe(true);
    expect(root.querySelector('app-toast [role="status"]')?.textContent).toContain('Mensagem de teste');
    toast.dismiss();
    fixture.detectChanges();
    expect(preview.hidden).toBe(false);
  });

  it('provides a skip link that focuses the main content', async () => {
    const fixture = await renderAt('/');
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLAnchorElement>('.skip-link')!.click();
    expect(document.activeElement).toBe(root.querySelector('main'));
  });

  it('renders customer workspace navigation without administrative links', async () => {
    const fixture = await renderAt('/customer/booking', 'CUSTOMER');
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent).toBe('Agendar horário');
    expect(navLinks(root).map((link) => link.getAttribute('href'))).toEqual(['/customer', '/customer/booking']);
    expect(root.querySelector('.preview-note span')?.textContent).toContain('DEV');
    expect(root.querySelector('main .preview-note')).toBeNull();
    expect(root.querySelector('#main-navigation a.is-active[aria-current="page"]')?.getAttribute('href')).toBe('/customer/booking');
    expect(root.querySelector('#mobile-navigation nav a.is-active[aria-current="page"]')?.getAttribute('href')).toBe('/customer/booking');
  });

  it('renders administrative workspace navigation and the selected destination', async () => {
    const fixture = await renderAt('/admin/business-hours', 'ADMIN');
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent).toBe('Expediente');
    expect(navLinks(root).map((link) => link.getAttribute('href'))).toEqual(['/admin', '/admin/services', '/admin/business-hours', '/admin/blocked-periods']);
    expect(root.querySelector('#main-navigation a.is-active[aria-current="page"]')?.getAttribute('href')).toBe('/admin/business-hours');
    expect(root.querySelector('#mobile-navigation nav a.is-active[aria-current="page"]')?.getAttribute('href')).toBe('/admin/business-hours');
  });

  it('does not expose the obsolete development workspace routes', async () => {
    const fixture = await renderAt('/dev/admin');
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Página não encontrada');
  });
});
