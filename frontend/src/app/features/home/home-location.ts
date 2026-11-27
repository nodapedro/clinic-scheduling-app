import { Component } from '@angular/core';
import { CLINIC_INFORMATION } from '../../shared/clinic/clinic-information';

@Component({
  selector: 'section[appHomeLocation]',
  templateUrl: './home-location.html',
  styleUrl: './home-location.scss',
})
export class HomeLocation {
  readonly clinic = CLINIC_INFORMATION;
}
