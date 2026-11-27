import { Component, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';

@Component({
  selector: 'app-back-link',
  imports: [RouterLink],
  template: `<a [routerLink]="destination()" [queryParams]="queryParams()" [attr.aria-label]="label()">
    <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7" /></svg>
  </a>`,
  styles: [`
    :host { display: inline-flex; }
    a { display: inline-flex; align-items: center; justify-content: center; inline-size: var(--control-height-compact); min-block-size: var(--control-height-compact); border-radius: var(--radius-md); color: var(--color-text-secondary); text-decoration: none; touch-action: manipulation; transition: background-color 120ms, transform 120ms; }
    @media (hover: hover) { a:hover { background: var(--color-primary); } }
    a:active { background: var(--color-primary-pressed); transform: scale(.98); }
    @media (prefers-reduced-motion: reduce) { a { transition: none; } a:active { transform: none; } }
  `],
})
export class BackLink {
  readonly queryParams = input<Params | null>(null);
  readonly destination = input.required<string>();
  readonly label = input.required<string>();
}
