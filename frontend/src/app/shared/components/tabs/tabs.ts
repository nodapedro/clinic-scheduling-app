import { NgTemplateOutlet } from '@angular/common';
import { Component, Directive, ElementRef, TemplateRef, contentChildren, inject, input, model, viewChildren } from '@angular/core';

@Directive({ selector: 'ng-template[appTab]' })
export class Tab {
  readonly label = input.required<string>();
  readonly template = inject(TemplateRef<unknown>);
}
@Component({ selector: 'app-tabs', imports: [NgTemplateOutlet], templateUrl: './tabs.html', styleUrl: './tabs.scss' })
export class Tabs {
  readonly tabsId = input.required<string>();
  readonly label = input.required<string>();
  readonly activeIndex = model(0);
  readonly tabs = contentChildren(Tab);
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');
  selectedIndex(): number { return Math.max(0, Math.min(this.activeIndex(), this.tabs().length - 1)); }
  select(index: number): void { this.activeIndex.set(index); }
  onKeydown(event: KeyboardEvent, index: number): void {
    const count = this.tabs().length;
    if (!count) return;
    let next: number;
    switch (event.key) {
      case 'ArrowRight': next = (index + 1) % count; break;
      case 'ArrowLeft': next = (index - 1 + count) % count; break;
      case 'Home': next = 0; break;
      case 'End': next = count - 1; break;
      default: return;
    }
    event.preventDefault();
    this.select(next);
    this.buttons()[next]?.nativeElement.focus();
  }
}
