import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-navigation-placeholder',
  template: '<section class="stack placeholder-panel"><h1>{{ heading }}</h1><p>{{ description }}</p></section>',
  styles: `
    .placeholder-panel { padding: var(--panel-padding); background: var(--color-surface); border-radius: var(--radius-lg); }
  `,
})
export class NavigationPlaceholder {
  private readonly route = inject(ActivatedRoute);
  get heading(): string { return this.route.snapshot.data['heading'] as string; }
  get description(): string { return this.route.snapshot.data['description'] as string; }
}
