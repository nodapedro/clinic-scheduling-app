import { Component } from '@angular/core';

@Component({
  selector: 'button[appActionCard], a[appActionCard]',
  template: '<span class="content"><ng-content /></span><span class="direction" aria-hidden="true"></span>',
  styleUrl: './action-card.scss',
})
export class ActionCard {}
