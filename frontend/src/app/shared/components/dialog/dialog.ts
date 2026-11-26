import { Component, ElementRef, input, output, viewChild } from '@angular/core';
import { Button } from '../button/button';
@Component({
  selector: 'app-dialog', imports: [Button], templateUrl: './dialog.html', styleUrl: './dialog.scss',
})
export class Dialog {
  readonly dialogId = input.required<string>();
  readonly title = input.required<string>();
  readonly closed = output<void>();
  private readonly element = viewChild.required<ElementRef<HTMLDialogElement>>('nativeDialog');
  private previousFocus: HTMLElement | null = null;
  open(): void {
    const dialog = this.element().nativeElement;
    if (dialog.open) return;
    this.previousFocus = dialog.ownerDocument.activeElement as HTMLElement | null;
    dialog.showModal();
  }
  close(): void { this.element().nativeElement.close(); }
  onClosed(): void {
    if (this.previousFocus?.isConnected) this.previousFocus.focus();
    this.previousFocus = null;
    this.closed.emit();
  }
}
