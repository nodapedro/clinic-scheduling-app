import { PublicCatalogueState } from '../../core/api/public-catalogue-state';
import { Component, ElementRef, computed, effect, inject, isDevMode, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Button } from '../../shared/components/button/button';
import { IconButton } from '../../shared/components/icon-button/icon-button';
import { Toast, ToastService } from '../../shared/components/toast/toast';
import { SessionStore } from '../../core/session/session-store';
import { matchedWorkspacePath, workspaceHome } from '../../core/guards/access-navigation';
import { normalizeApiError } from '../../core/api/api-error';
import { LayoutKind, layoutNavigation } from './layout-navigation';
import { formatPhone } from '../../shared/utils/format-phone';

@Component({
  selector: 'app-application-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Button, IconButton, Toast],
  templateUrl: './application-layout.html',
  styleUrl: './application-layout.scss',
  host: { '(window:resize)': 'onViewportResize()' },
})
export class ApplicationLayout {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly menuDialog = viewChild<ElementRef<HTMLDialogElement>>('menuDialog');
  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly mainContent = viewChild<ElementRef<HTMLElement>>('mainContent');

  readonly kind: LayoutKind = this.route.snapshot.data['layout'] as LayoutKind;
  readonly navigation = layoutNavigation[this.kind];
  private readonly catalogueState = inject(PublicCatalogueState);
  readonly menuItems = computed(() => this.navigation.items.filter(item =>
    this.kind !== 'public' || item.fragment !== 'servicos' || this.catalogueState.hasServices() !== false));
  readonly menuOpen = signal(false);
  readonly session = inject(SessionStore);
  readonly formatPhone = formatPhone;
  readonly workspacePath = computed(() => {
    const user = this.session.user();
    return user ? workspaceHome(user.role) : null;
  });
  readonly workspaceVisible = computed(() => this.kind === 'public' ||
    this.session.user()?.role === (this.kind === 'customer' ? 'CUSTOMER' : 'ADMIN'));
  readonly appointmentListRoute = signal(this.isAppointmentListRoute());
  private isAppointmentListRoute(): boolean {
    const path = this.router.url.split(/[?#]/, 1)[0].replace(/\/$/, '');
    return path === '/customer' || path === '/admin';
  }
  readonly showDevIndicator = isDevMode() && this.kind !== 'public';
  readonly toastService = inject(ToastService);

  constructor() {
    // Guards run on navigation; this effect also handles a session lost while
    // a workspace is already active. Do not expose its content during reconciliation.
    effect(() => {
      const state = this.session.state();
      if (this.kind === 'public' || this.session.busy() || this.workspaceVisible()) return;
      if (state.status === 'unknown') return;
      untracked(() => {
        this.closeMenu(true);
        const destination = state.status === 'authenticated'
          ? this.router.parseUrl(workspaceHome(state.user.role))
          : state.status === 'anonymous' && state.reason === 'signed-out'
            ? this.router.parseUrl('/')
            : this.router.createUrlTree(['/login'], { queryParams: {
                returnUrl: matchedWorkspacePath(this.router.routerState.snapshot) ?? (this.kind === 'customer' ? '/customer' : '/admin'),
              } });
        void this.router.navigateByUrl(destination, { replaceUrl: true });
      });
    });
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.appointmentListRoute.set(this.isAppointmentListRoute());
        if (this.menuOpen()) this.closeMenu(true);
      }
    });
  }

  goToLogin(): void {
    this.closeMenu(true);
    void this.router.navigateByUrl('/login');
  }

  async logout(): Promise<void> {
    if (this.session.busy()) return;
    this.closeMenu(true);
    try {
      await this.session.logout();
      this.toastService.show('Você saiu da sua conta.', 'success');
      // Workspace session-loss effect handles protected routes.
      if (this.kind === 'public') await this.router.navigateByUrl('/', { replaceUrl: true });
    } catch (cause) {
      this.toastService.show(normalizeApiError(cause).message, 'error');
    }
  }

  openMenu(): void {
    const dialog = this.menuDialog()?.nativeElement;
    const trigger = this.menuButton()?.nativeElement;
    if (!dialog || !trigger || dialog.open) return;
    const rect = trigger.getBoundingClientRect();
    dialog.style.setProperty('--menu-anchor-top', `${Math.max(0, rect.top)}px`);
    dialog.style.setProperty('--menu-anchor-right', `${Math.max(0, document.documentElement.clientWidth - rect.right)}px`);
    dialog.showModal();
    this.menuOpen.set(true);
    this.closeButton()?.nativeElement.focus({ preventScroll: true });
  }

  closeMenu(focusContent = false): void {
    const dialog = this.menuDialog()?.nativeElement;
    if (!dialog?.open) return;
    dialog.close();
    this.menuOpen.set(false);
    const target = focusContent ? this.mainContent()?.nativeElement : this.menuButton()?.nativeElement;
    target?.focus({ preventScroll: true });
  }

  onCancel(event: Event): void {
    event.preventDefault();
    this.closeMenu();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === this.menuDialog()?.nativeElement) this.closeMenu();
  }

  onViewportResize(): void {
    if (this.menuOpen()) this.closeMenu(true);
  }

  onNavigationClick(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (this.menuOpen()) this.closeMenu(true);
  }

  skipToContent(event: MouseEvent): void {
    event.preventDefault();
    this.mainContent()?.nativeElement.focus();
  }
}
