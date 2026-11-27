import { Component, Injectable, OnDestroy, inject, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'info';
export interface ToastMessage { readonly text: string; readonly kind: ToastKind; }

const dismissalDelay: Readonly<Record<ToastKind, number>> = {
  success: 3000,
  info: 3000,
  error: 5000,
};

@Injectable({ providedIn: 'root' })
export class ToastService implements OnDestroy {
  private readonly current = signal<ToastMessage | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  readonly message = this.current.asReadonly();

  show(text: string, kind: ToastKind = 'info'): void {
    this.cancelTimer();
    this.current.set({ text, kind });
    this.timer = setTimeout(() => this.dismiss(), dismissalDelay[kind]);
  }

  dismiss(): void {
    this.cancelTimer();
    this.current.set(null);
  }

  ngOnDestroy(): void { this.cancelTimer(); }

  private cancelTimer(): void {
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }
}

@Component({ selector: 'app-toast', templateUrl: './toast.html', styleUrl: './toast.scss' })
export class Toast { readonly service = inject(ToastService); }
