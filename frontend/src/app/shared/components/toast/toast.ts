import { Component, Injectable, inject, signal } from '@angular/core';
export type ToastKind = 'success' | 'error' | 'info';
export interface ToastMessage { readonly text: string; readonly kind: ToastKind; }
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly current = signal<ToastMessage | null>(null);
  readonly message = this.current.asReadonly();
  show(text: string, kind: ToastKind = 'info'): void { this.current.set({ text, kind }); }
  dismiss(): void { this.current.set(null); }
}
@Component({ selector: 'app-toast', templateUrl: './toast.html', styleUrl: './toast.scss' })
export class Toast { readonly service = inject(ToastService); }
