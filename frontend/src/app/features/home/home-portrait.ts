import { Component } from '@angular/core';
import { CLINIC_INFORMATION } from '../../shared/clinic/clinic-information';

@Component({
  selector: 'figure[appHomePortrait]',
  templateUrl: './home-portrait.html',
  styleUrl: './home-portrait.scss',
})
export class HomePortrait {
  readonly clinic = CLINIC_INFORMATION;
}
