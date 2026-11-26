import { Component, input } from '@angular/core';
export type CardVariant = 'surface' | 'outlined' | 'action';
@Component({
  selector: 'app-card',
  template: '<ng-content />',
  styleUrl: './card.scss',
  host: { '[attr.data-variant]': 'variant()' },
})
export class Card { readonly variant = input<CardVariant>('surface'); }
