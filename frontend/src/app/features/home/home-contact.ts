import { Component } from '@angular/core';
import { CLINIC_INFORMATION } from '../../shared/clinic/clinic-information';

@Component({
  selector: 'section[appHomeContact]',
  templateUrl: './home-contact.html',
  styleUrl: './home-contact.scss',
})
export class HomeContact {
  readonly clinic = CLINIC_INFORMATION;
}
