import { Component, input, output } from '@angular/core';
import type { Service } from '../../core/api/api-contracts';
import { Button } from '../../shared/components/button/button';
import { LoadingIndicator } from '../../shared/components/loading-indicator/loading-indicator';
import { formatPrice } from '../../shared/utils/clinic-format';

@Component({
  selector: 'section[appHomeCatalogue]',
  imports: [Button, LoadingIndicator],
  templateUrl: './home-catalogue.html',
  styleUrl: './home-catalogue.scss',
})
export class HomeCatalogue {
  readonly services = input.required<Service[]>();
  readonly loading = input.required<boolean>();
  readonly error = input.required<string>();
  readonly retry = output<void>();
  readonly formatPrice = formatPrice;
}
