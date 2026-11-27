import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiInterceptor } from '../../core/api/api.interceptor';
import type { AppointmentDetails, Service, TimeSlot } from '../../core/api/api-contracts';
import { CSRF_HEADER, CSRF_URL } from '../../core/api/csrf-token.service';
import { addCalendarDays, clinicDateKey, formatClinicTime, formatPrice } from '../../shared/utils/clinic-format';
import { Home } from '../home/home';
import { BookingPage } from './booking/booking-page';
import { customerBookingDateRule } from './booking/booking-date-policy';
import { findSelectableDate, weekdayOf } from '../../shared/utils/calendar-date';
import { appointmentColumns, appointmentPageSize } from '../../shared/utils/appointment-page-size';
import { AppointmentsPage } from './appointments/appointments-page';

const service: Service = { id: 'service-1', name: 'Tratamento podológico', description: 'Atendimento', price: '120.00', durationMinutes: 60, isActive: true, createdAt: '', updatedAt: '' };
const other: Service = { ...service, id: 'service-2', name: 'Outro procedimento' };
const token = 'a'.repeat(64);
const date = findSelectableDate(addCalendarDays(clinicDateKey(), 1), 1, day => !customerBookingDateRule(day)?.disabled)!;
const slot: TimeSlot = { startsAt: `${date}T13:00:00.000Z`, endsAt: `${date}T14:00:00.000Z` };
const appointment: AppointmentDetails = { ...slot, id: 'appointment-1', serviceId: service.id, customerId: 'customer-1', status: 'PENDING', priceSnapshot: '120.00', durationSnapshot: 60, serviceName: service.name, customerName: 'Example', customerPhone: '43999999999', createdAt: '', updatedAt: '' };
const pageResponse = (items: AppointmentDetails[], page = 1, totalPages = 1) => {
  const limit = appointmentPageSize(window.innerWidth, window.innerHeight, 'customer');
  return { appointments: items, pagination: { page, limit, total: totalPages === 2 ? limit + 1 : items.length, totalPages } };
};

function expectAvailability(http: HttpTestingController, id: string, day: string) {
  return http.expectOne(req => req.url === '/api/availability' && req.params.get('serviceId') === id && req.params.get('date') === day);
}
function expectDates(http: HttpTestingController, id: string) {
  return http.expectOne(req => req.url === '/api/availability/dates' && req.params.get('serviceId') === id);
}
function flushDates(http: HttpTestingController, id: string, dates: string[]) {
  const req = expectDates(http, id);
  req.flush({ serviceId:id, from:req.request.params.get('from'), to:req.request.params.get('to'), timezone:'America/Sao_Paulo', availableDates: dates });
}
function availability(id: string, day: string, slots: TimeSlot[] = [slot]) {
  return { serviceId: id, date: day, timezone: 'America/Sao_Paulo', durationMinutes: 60, slotIntervalMinutes: 15, slots };
}

describe('Customer booking and catalogue', () => {
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Home, BookingPage, AppointmentsPage], providers: [provideRouter([]), provideHttpClient(withInterceptors([apiInterceptor])), provideHttpClientTesting()] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function booking() {
    const fixture = TestBed.createComponent(BookingPage);
    http.expectOne('/api/services').flush({ services: [service, other] });
    fixture.detectChanges();
    return fixture;
  }
  function choose(fixture: ReturnType<typeof booking>) {
    const component = fixture.componentInstance;
    component.chooseDate(date);
    component.chooseService(service.id);
    expectAvailability(http, service.id, date).flush(availability(service.id, date));
    flushDates(http, service.id, [date]);
    component.chooseSlot(slotFrom(component));
    component.review();
    fixture.detectChanges();
    return component;
  }
  function slotFrom(component: BookingPage): TimeSlot { return component.slots()[0]; }
  function list(items = [appointment], totalPages = 1) {
    const fixture = TestBed.createComponent(AppointmentsPage);
    http.expectOne(req => req.url === '/api/appointments' && req.params.get('page') === '1' && req.params.get('status') === null && req.params.get('limit') === String(appointmentPageSize(window.innerWidth, window.innerHeight, 'customer')) && req.params.get('groupedColumns') === (appointmentColumns(window.innerWidth, 'customer')?.toString() ?? null)).flush(pageResponse(items, 1, totalPages));
    fixture.detectChanges();
    return fixture;
  }

  it('loads the actual public catalogue and links a guest to login with a booking destination', () => {
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/services').flush({ services: [service] });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('#servicos')?.textContent).toContain(service.name);
    expect(root.querySelector('.booking-action')?.getAttribute('href')).toBe('/login?returnUrl=%2Fcustomer%2Fbooking');
  });
  it('hides the public services panel only after an empty catalogue succeeds', () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('section#servicos')).not.toBeNull();
    http.expectOne('/api/services').flush({ services: [] });
    fixture.detectChanges();
    expect(root.querySelector('section#servicos')).toBeNull();
    expect(root.querySelector('.catalogue-empty')).not.toBeNull();
    expect(root.querySelector('#sobre')).not.toBeNull();
    expect(root.textContent).not.toContain('Nenhum procedimento disponível');
    fixture.componentInstance.load();
    http.expectOne('/api/services').flush({ services: [service] });
    fixture.detectChanges();
    expect(root.querySelector('section#servicos')?.textContent).toContain(service.name);
  });
  it('keeps the public catalogue retry visible when loading fails', () => {
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/services').flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('section#servicos [role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Tentar novamente');
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('section#servicos button')!.click();
    http.expectOne('/api/services').flush({ services: [service] });
    fixture.detectChanges();
    expect(root.querySelector('#servicos')?.textContent).toContain(service.name);
  });
  it('selects the responsive catalogue layout from the rendered service count', () => {
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/services').flush({ services: Array.from({ length: 5 }, (_, index) => ({ ...service, id: `service-${index}` })) });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.home-grid.catalogue-four.catalogue-five')).not.toBeNull();
    expect(root.querySelectorAll('.procedure')).toHaveLength(5);
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(root.querySelector('.home-grid.catalogue-five')).toBeNull();
    http.expectOne('/api/services').flush({ services: [service] });
    fixture.detectChanges();
    expect(root.querySelectorAll('.procedure')).toHaveLength(1);
  });
  it('handles an empty catalogue without requesting availability', () => {
    const fixture = TestBed.createComponent(BookingPage);
    http.expectOne('/api/services').flush({ services: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhum procedimento disponível');
    http.expectNone('/api/availability');
  });
  it('clears old availability and selection when service or date changes', () => {
    const fixture = booking(); const component = fixture.componentInstance;
    component.chooseDate(date);
    component.chooseService(service.id);
    const previous = expectAvailability(http, service.id, date);
    const previousDates = expectDates(http, service.id);
    component.chooseService(other.id);
    expect(previous.cancelled).toBe(true); expect(previousDates.cancelled).toBe(true);
    expectAvailability(http, other.id, date).flush(availability(other.id, date));
    component.chooseSlot(slotFrom(component));
    const nextDate = findSelectableDate(addCalendarDays(date, 1), 1, day => !customerBookingDateRule(day)?.disabled)!;
    flushDates(http, other.id, [date, nextDate]);
    component.chooseDate(nextDate);
    expect(component.selected()).toBeNull();
    expectAvailability(http, other.id, nextDate).flush(availability(other.id, nextDate, []));
    expect(component.slots()).toEqual([]);
  });
  it('does not request availability for Sunday or change the current booking date', () => {
    const component = booking().componentInstance;
    component.chooseDate(date);
    component.chooseService(service.id);
    expectAvailability(http, service.id, date).flush(availability(service.id, date));
    flushDates(http, service.id, [date]);
    const sunday = findSelectableDate(date, 1, day => weekdayOf(day) === 0)!;
    component.chooseDate(sunday);
    expect(component.date()).toBe(date);
    http.expectNone(req => req.url === '/api/availability');
  });
  it('requires review and sends only the selected service and unchanged UTC instant with CSRF', () => {
    const fixture = booking(); const component = fixture.componentInstance;
    component.confirm(); http.expectNone(CSRF_URL);
    choose(fixture);
    expect(fixture.nativeElement.textContent).toContain('Revise seu agendamento');
    component.confirm(); component.confirm();
    http.expectOne(CSRF_URL).flush({ csrfToken: token });
    const req = http.expectOne('/api/appointments');
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get(CSRF_HEADER)).toBe(token);
    expect(req.request.body).toEqual({ serviceId: service.id, startsAt: slot.startsAt });
    req.flush({ appointment });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Agendamento solicitado!');
    expect(fixture.nativeElement.textContent).toContain('Pendente');
  });
  it('refreshes availability and requires a new selection after a booking conflict', () => {
    const fixture = booking(); const component = choose(fixture);
    component.confirm(); http.expectOne(CSRF_URL).flush({ csrfToken: token });
    http.expectOne('/api/appointments').flush({ error: { code: 'APPOINTMENT_CONFLICT' } }, { status: 409, statusText: 'Conflict' });
    expectAvailability(http, service.id, date).flush(availability(service.id, date, []));
    flushDates(http, service.id, []);
    fixture.detectChanges();
    expect(component.selected()).toBeNull();
    expect(component.reviewing()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Este horário não está mais disponível');
    http.expectNone('/api/appointments');
  });
  it('refreshes services on opening the procedure picker and clears a removed selection', () => {
    const fixture = booking(); const component = fixture.componentInstance;
    component.chooseDate(date); component.chooseService(service.id);
    expectAvailability(http, service.id, date).flush(availability(service.id, date));
    flushDates(http, service.id, [date]);
    component.chooseSlot(slotFrom(component)); fixture.detectChanges();
    fixture.nativeElement.querySelector('app-choice-picker button.trigger').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Carregando opções');
    expect(fixture.nativeElement.querySelectorAll('app-choice-picker .options button').length).toBe(0);
    http.expectOne('/api/services').flush({ services: [other] });
    fixture.detectChanges();
    expect(component.serviceId()).toBe('');
    expect(component.selected()).toBeNull();
    expect(component.slots()).toEqual([]);
    expect(fixture.nativeElement.querySelector('.service-notice[role=alert]').textContent).toContain('Procedimento indisponível');
    expect(fixture.nativeElement.textContent).toContain('Este procedimento não está mais disponível');
  });
  it('recovers when availability rejects a deactivated service', () => {
    const fixture = booking(); const component = fixture.componentInstance;
    component.chooseDate(date); component.chooseService(service.id);
    const dates = expectDates(http, service.id);
    expectAvailability(http, service.id, date).flush({ error: { code: 'SERVICE_NOT_FOUND' } }, { status: 404, statusText: 'Not Found' });
    expect(dates.cancelled).toBe(true);
    http.expectOne('/api/services').flush({ services: [other] });
    fixture.detectChanges();
    expect(component.serviceId()).toBe('');
    expect(fixture.nativeElement.textContent).toContain('Este procedimento não está mais disponível');
  });
  it('recovers from a range rejection and discards an older catalogue read', () => {
    const fixture = booking(); const component = fixture.componentInstance;
    component.chooseDate(date); component.chooseService(service.id);
    const slots = expectAvailability(http, service.id, date);
    const range = expectDates(http, service.id);
    component.loadServices(); const oldCatalogue = http.expectOne('/api/services');
    range.flush({ error: { code: 'SERVICE_NOT_FOUND' } }, { status: 404, statusText: 'Not Found' });
    expect(slots.cancelled).toBe(true);
    expect(oldCatalogue.cancelled).toBe(true);
    http.expectOne('/api/services').flush({ services: [] });
    fixture.detectChanges();
    expect(component.serviceId()).toBe('');
    expect(fixture.nativeElement.textContent).toContain('Procedimento indisponível');
    expect(fixture.nativeElement.textContent).toContain('Nenhum procedimento disponível');
  });
  it('returns to procedure selection when confirmation rejects a deactivated service', () => {
    const fixture = booking(); const component = choose(fixture);
    component.confirm(); http.expectOne(CSRF_URL).flush({ csrfToken: token });
    http.expectOne('/api/appointments').flush({ error: { code: 'SERVICE_NOT_FOUND' } }, { status: 404, statusText: 'Not Found' });
    http.expectOne('/api/services').flush({ services: [other] });
    fixture.detectChanges();
    expect(component.reviewing()).toBe(false);
    expect(component.serviceId()).toBe('');
    expect(component.selected()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Este procedimento não está mais disponível');
  });
  it('disables known unavailable dates and leaves unknown dates selectable after a range failure', () => {
    const component = booking().componentInstance;
    component.chooseDate(date); component.chooseService(service.id);
    expectAvailability(http, service.id, date).flush(availability(service.id, date));
    flushDates(http, service.id, [date]);
    const next = findSelectableDate(addCalendarDays(date, 1), 1, day => !customerBookingDateRule(day)?.disabled)!;
    expect(component.dateRule()(next)?.disabled).toBe(true);
    component.loadDates(); expectDates(http, service.id).flush({}, {status:503,statusText:'Unavailable'});
    expect(component.dateRule()(next)).toBeNull();
  });
  it('shows the authoritative booking limit and prevents an immediate duplicate submission', () => {
    const component = choose(booking()); component.confirm(); http.expectOne(CSRF_URL).flush({csrfToken:token});
    http.expectOne('/api/appointments').flush({error:{code:'APPOINTMENT_LIMIT_REACHED'}}, {status:409,statusText:'Conflict'});
    expect(component.limitReached()).toBe(true); expect(component.submitError()).toContain('limite');
    component.confirm(); http.expectNone('/api/appointments');
  });
  it('does not repeat an uncertain booking write' , () => {
    const fixture = booking(); const component = choose(fixture);
    component.confirm(); http.expectOne(CSRF_URL).flush({ csrfToken: token });
    http.expectOne('/api/appointments').flush({ error: { code: 'INTERNAL_SERVER_ERROR' } }, { status: 500, statusText: 'Server error' });
    fixture.detectChanges();
    expect(component.uncertain()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Consulte seus agendamentos');
    component.confirm(); http.expectNone('/api/appointments');
  });
  it('lists and filters appointments on the server and paginates', () => {
    const fixture = list([appointment], 2); const component = fixture.componentInstance;
    expect(fixture.nativeElement.textContent).toContain(service.name);
    component.load(2);
    http.expectOne(req => req.url === '/api/appointments' && req.params.get('page') === '2').flush(pageResponse([appointment], 2, 2));
    expect(component.pagination()?.page).toBe(2);
    fixture.detectChanges();
    const filters = fixture.nativeElement.querySelectorAll('.status-filter button') as NodeListOf<HTMLButtonElement>;
    expect(filters).toHaveLength(5);
    expect(filters[0].getAttribute('aria-pressed')).toBe('true');
    filters[0].click();
    http.expectNone(req => req.url === '/api/appointments');
    filters[4].click();
    http.expectOne(req => req.url === '/api/appointments' && req.params.get('status') === 'CANCELLED' && req.params.get('page') === '1').flush(pageResponse([], 1, 0));
    expect(component.appointments()).toEqual([]);
    fixture.detectChanges();
    expect(filters[4].getAttribute('aria-pressed')).toBe('true');
    expect(filters[0].getAttribute('aria-pressed')).toBe('false');
  });
  it('opens the compact status disclosure and applies the selected status only once', () => {
    const fixture = list();
    const root: HTMLElement = fixture.nativeElement;
    const trigger = root.querySelector<HTMLButtonElement>('.filter-trigger')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    trigger.click(); fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('.status-filter')?.classList.contains('is-open')).toBe(true);
    const pending = root.querySelectorAll<HTMLButtonElement>('.status-filter button')[1];
    pending.click();
    http.expectOne(req => req.url === '/api/appointments' && req.params.get('status') === 'PENDING' && req.params.get('page') === '1').flush(pageResponse([appointment]));
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.textContent).toContain('Pendentes');
    expect(pending.getAttribute('aria-pressed')).toBe('true');
    trigger.click(); fixture.detectChanges(); pending.click();
    http.expectNone(req => req.url === '/api/appointments');
    fixture.detectChanges(); expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
  it('dismisses the status disclosure with Escape and outside click without changing status', () => {
    const fixture = list();
    const root: HTMLElement = fixture.nativeElement;
    const trigger = root.querySelector<HTMLButtonElement>('.filter-trigger')!;
    trigger.click(); fixture.detectChanges();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    fixture.detectChanges(); expect(trigger.getAttribute('aria-expanded')).toBe('false');
    trigger.click(); fixture.detectChanges();
    document.body.click(); fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.componentInstance.status()).toBe('');
    http.expectNone(req => req.url === '/api/appointments');
  });
  it('provides desktop header and mobile banner actions with the correct destination', () => {
    const fixture = list();
    const action = fixture.nativeElement.querySelector('.appointments-heading a.booking-action') as HTMLAnchorElement;
    expect(action.getAttribute('href')).toBe('/customer/booking');
    expect(action.textContent).toContain('Novo agendamento');
    const mobile = fixture.nativeElement.querySelector('a.mobile-booking-action') as HTMLAnchorElement;
    expect(mobile.getAttribute('href')).toBe('/customer/booking');
    expect(mobile.textContent).toContain('Precisa de atendimento?');
    expect(fixture.nativeElement.querySelector('a[appActionCard]')).toBeNull();
  });
  it('renders active and historical appointments in independent grids with a single pager', () => {
    const cancelled: AppointmentDetails = { ...appointment, id: 'cancelled', status: 'CANCELLED' };
    const completed: AppointmentDetails = { ...appointment, id: 'completed', status: 'COMPLETED' };
    const fixture = list([appointment, cancelled, completed], 2);
    const root: HTMLElement = fixture.nativeElement;
    const groups = root.querySelectorAll('.appointment-group');
    expect(groups).toHaveLength(2);
    expect(groups[0].textContent).toContain('Atendimentos ativos');
    expect(groups[0].querySelectorAll('.appointment')).toHaveLength(1);
    expect(groups[0].querySelector('.cancel-appointment')).not.toBeNull();
    expect(groups[1].textContent).toContain('Histórico');
    expect(groups[1].querySelectorAll('.appointment')).toHaveLength(2);
    expect(groups[1].querySelector('.cancel-appointment')).toBeNull();
    expect(root.querySelectorAll('.appointment-pagination')).toHaveLength(1);
    expect(root.querySelector<HTMLButtonElement>('[aria-label="Página anterior"]')?.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('[aria-label="Próxima página"]')?.disabled).toBe(false);
  });
  it('shows location and WhatsApp on active appointment cards, not history', () => {
    const fixture = list([{ ...appointment, serviceName: 'Remoção Unha Encarnada' }, { ...appointment, id: 'history', status: 'COMPLETED' }]);
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('.appointment-card');
    expect(cards[0].querySelector('h3')?.textContent).toBe('Remoção Unha Encarnada');
    const details = cards[0].querySelectorAll('.meta-line');
    expect(details[0].querySelector('app-ui-icon')).not.toBeNull();
    expect(details[2].textContent).toContain('Rua Espírito Santo, 653');
    expect(details[2].textContent).toContain('Sala 604');
    expect(details[2].querySelector('a')?.getAttribute('href')).toContain('google.com/maps');
    expect(details[3].querySelector('a')?.getAttribute('href')).toBe('https://wa.me/5543984324391');
    expect(cards[1].querySelectorAll('.card-link')).toHaveLength(0);
    expect(cards[0].querySelector('.card-actions button')?.getAttribute('data-variant')).toBe('secondary');
  });
  it('resets the page when changing to the mobile page size', () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'innerWidth');
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
      const fixture = list([appointment], 2);
      fixture.componentInstance.load(2);
      http.expectOne(req => req.url === '/api/appointments' && req.params.get('page') === '2').flush(pageResponse([appointment], 2, 2));
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
      fixture.componentInstance.onViewportResize();
      http.expectOne(req => req.url === '/api/appointments' && req.params.get('page') === '1' && req.params.get('limit') === '10').flush(pageResponse([appointment]));
      fixture.componentInstance.onViewportResize();
      http.expectNone(req => req.url === '/api/appointments');
    } finally {
      if (descriptor) Object.defineProperty(window, 'innerWidth', descriptor);
      else Reflect.deleteProperty(window, 'innerWidth');
    }
  });
  it('only offers cancellation for future active appointments and requires explicit confirmation', () => {
    const fixture = list(); const component = fixture.componentInstance;
    expect(component.canCancel(appointment)).toBe(true);
    expect(component.canCancel({ ...appointment, status: 'COMPLETED' })).toBe(false);
    expect(component.canCancel({ ...appointment, startsAt: '2000-01-01T00:00:00Z' })).toBe(false);
    component.confirmCancel(appointment); http.expectNone(CSRF_URL);
    component.requestCancel(appointment); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Confirmar cancelamento');
    component.confirmCancel(appointment); component.confirmCancel(appointment);
    http.expectOne(CSRF_URL).flush({ csrfToken: token });
    const req = http.expectOne('/api/appointments/appointment-1/cancel');
    expect(req.request.method).toBe('PATCH'); expect(req.request.body).toEqual({});
    req.flush({ appointment: { ...appointment, status: 'CANCELLED' } });
    http.expectOne(req => req.url === '/api/appointments' && req.method === 'GET').flush(pageResponse([{ ...appointment, status: 'CANCELLED' }]));
    expect(component.appointments()[0].status).toBe('CANCELLED');
  });
  it('formats dates in the clinic timezone and handles the inclusive booking window across months', () => {
    expect(clinicDateKey(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11-30');
    expect(formatClinicTime('2026-12-01T02:00:00Z')).toBe('23:00');
    expect(addCalendarDays('2026-12-31', 60)).toBe('2027-03-01');
    expect(formatPrice('120.00')).toContain('120,00');
  });
});
