import { Component, input } from '@angular/core';

@Component({
  selector: 'button[appActionCard], a[appActionCard]',
  host: { '[class.action-card-expanded]': 'expanded()' },
  template: `<span class="content"><ng-content /></span><span class="direction" aria-hidden="true"><svg class="expanded-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18 18 6M8 6h10v10" /></svg></span>`,
  styleUrl: './action-card.scss',
})
export class ActionCard {
  readonly expanded = input(false);
}
