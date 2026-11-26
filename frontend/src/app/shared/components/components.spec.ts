import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Button } from './button/button';
import { IconButton } from './icon-button/icon-button';
import { FieldControl, FormField } from './form-field/form-field';
import { ActionCard } from './card/action-card';
import { Card } from './card/card';
import { StatusBadge } from './status-badge/status-badge';
import { Tab, Tabs } from './tabs/tabs';
import { Toast, ToastService } from './toast/toast';
import { EmptyState } from './empty-state/empty-state';
import { LoadingIndicator } from './loading-indicator/loading-indicator';
import { Dialog } from './dialog/dialog';
@Component({ imports: [Button, IconButton, FieldControl, FormField, Card, ActionCard, StatusBadge, Tab, Tabs, Toast, EmptyState, LoadingIndicator, Dialog], template: `
  <button appButton type="button" [loading]="true">Salvando</button>
  <button appIconButton type="button" label="Fechar">×</button>
  <app-form-field #field="formField" controlId="email" label="E-mail" hint="Ajuda" error="Inválido"><input appFieldControl [controlId]="field.controlId()" [descriptionIds]="field.descriptionIds()" [invalid]="true" /></app-form-field>
  <app-card variant="outlined">Conteúdo</app-card>
  <button appActionCard type="button" (click)="actionCount = actionCount + 1">Abrir</button>
  <a appActionCard href="/example">Navegar</a>
  <app-status-badge status="PENDING" /><app-status-badge status="CONFIRMED" /><app-status-badge status="COMPLETED" /><app-status-badge status="CANCELLED" />
  <app-tabs tabsId="history" label="Histórico"><ng-template appTab label="Concluídos">A</ng-template><ng-template appTab label="Cancelados">B</ng-template></app-tabs>
  <app-toast /><app-empty-state title="Vazio" description="Sem registros" /><app-loading-indicator />
  <app-dialog dialogId="confirm" title="Confirmar?">Mensagem</app-dialog>
` })
class TestHost { actionCount = 0; }
describe('Shared UI components', () => {
  function setup() { const fixture = TestBed.createComponent(TestHost); fixture.detectChanges(); return fixture; }
  it('disables a loading native button and exposes busy state', () => { const f = setup(); const b = f.nativeElement.querySelector('button[appButton]'); expect(b.disabled).toBe(true); expect(b.getAttribute('aria-busy')).toBe('true'); });
  it('labels an icon-only button', () => { const f = setup(); expect(f.nativeElement.querySelector('button[appIconButton]').getAttribute('aria-label')).toBe('Fechar'); });
  it('associates the field label and error while hiding the hint', () => { const f = setup(); const e = f.nativeElement; expect(e.querySelector('label').htmlFor).toBe('email'); expect(e.querySelector('input').getAttribute('aria-describedby')).toBe('email-error'); expect(e.querySelector('#email-hint')).toBeNull(); expect(e.querySelector('input').getAttribute('aria-invalid')).toBe('true'); });
  it('projects card content and applies its variant', () => { const f = setup(); const card = f.nativeElement.querySelector('app-card'); expect(card.textContent).toContain('Conteúdo'); expect(card.getAttribute('data-variant')).toBe('outlined'); });
  it('uses native interactive action cards with decorative direction indicators', () => {
    const f = setup();
    const button = f.nativeElement.querySelector('button[appActionCard]') as HTMLButtonElement;
    const link = f.nativeElement.querySelector('a[appActionCard]') as HTMLAnchorElement;
    expect(button.querySelector('.direction')?.getAttribute('aria-hidden')).toBe('true');
    expect(link.getAttribute('href')).toBe('/example');
    button.click();
    expect(f.componentInstance.actionCount).toBe(1);
  });
  it('keeps only the selected tab and visible panel in the sequential tab order', () => {
    const f = setup();
    const tabs = f.nativeElement.querySelectorAll('[role="tab"]');
    expect(tabs[0].tabIndex).toBe(0);
    expect(tabs[1].tabIndex).toBe(-1);
    tabs[1].click(); f.detectChanges();
    expect(tabs[0].tabIndex).toBe(-1);
    expect(tabs[1].tabIndex).toBe(0);
    expect(f.nativeElement.querySelector('#history-panel-0').hidden).toBe(true);
    expect(f.nativeElement.querySelector('#history-panel-1').hidden).toBe(false);
  });
  it('renders all four appointment status labels', () => { const f = setup(); const badges = Array.from(f.nativeElement.querySelectorAll('app-status-badge') as NodeListOf<HTMLElement>); expect(badges.map(b => b.textContent?.trim())).toEqual(['Pendente', 'Confirmado', 'Concluído', 'Cancelado']); });
  it('switches tabs on click', () => { const f = setup(); const tabs = f.nativeElement.querySelectorAll('[role="tab"]'); tabs[1].click(); f.detectChanges(); expect(tabs[1].getAttribute('aria-selected')).toBe('true'); expect(f.nativeElement.querySelector('#history-panel-0').hidden).toBe(true); expect(f.nativeElement.querySelector('#history-panel-1').hidden).toBe(false); });
  it('supports arrow navigation with wrapping', () => { const f = setup(); const tabs = f.nativeElement.querySelectorAll('[role="tab"]'); tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })); f.detectChanges(); expect(tabs[1].getAttribute('aria-selected')).toBe('true'); });
  it('announces error messages and dismisses them', () => { const f = setup(); const service = TestBed.inject(ToastService); service.show('Falha', 'error'); f.detectChanges(); expect(f.nativeElement.querySelector('app-toast [role="alert"]').textContent).toContain('Falha'); f.nativeElement.querySelector('app-toast button[aria-label="Fechar mensagem"]').click(); f.detectChanges(); expect(f.nativeElement.querySelector('app-toast [role="alert"]').textContent.trim()).toBe(''); });
  it('renders decorative feedback icons for each toast kind', () => { const f = setup(); const service = TestBed.inject(ToastService); for (const kind of ['success', 'info', 'error'] as const) { service.show('Mensagem', kind); f.detectChanges(); const icon = f.nativeElement.querySelector('app-toast .message-icon'); expect(icon).not.toBeNull(); expect(icon.getAttribute('aria-hidden')).toBe('true'); expect(f.nativeElement.querySelector('app-toast .notification').getAttribute('data-kind')).toBe(kind); } service.dismiss(); f.detectChanges(); expect(f.nativeElement.querySelector('app-toast .message-icon')).toBeNull(); });
  it('renders empty and loading states', () => { const f = setup(); expect(f.nativeElement.querySelector('app-empty-state').textContent).toContain('Sem registros'); expect(f.nativeElement.querySelector('app-loading-indicator').getAttribute('role')).toBe('status'); });
  it('associates the native dialog with its title', () => { const f = setup(); const dialog = f.nativeElement.querySelector('dialog'); expect(dialog.getAttribute('aria-labelledby')).toBe('confirm-title'); expect(dialog.open).toBe(false); });
});
