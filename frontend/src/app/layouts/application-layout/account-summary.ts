import { Component, input } from '@angular/core';
import type { PublicUser } from '../../core/api/api-contracts';
import { formatPhone } from '../../shared/utils/format-phone';

@Component({
  selector: 'section[appAccountSummary]',
  templateUrl: './account-summary.html',
  styleUrl: './account-summary.scss',
})
export class AccountSummary {
  readonly user = input.required<PublicUser>();
  readonly formatPhone = formatPhone;
}
