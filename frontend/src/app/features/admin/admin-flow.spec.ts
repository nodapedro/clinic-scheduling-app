import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { apiInterceptor } from '../../core/api/api.interceptor';
import type { AppointmentDetails, Service, BusinessHours, BlockedPeriod } from '../../core/api/api-contracts';
import { CSRF_HEADER, CSRF_URL } from '../../core/api/csrf-token.service';
import { addCalendarDays, clinicDateKey } from '../../shared/utils/clinic-format';
import { appointmentColumns, appointmentPageSize } from '../../shared/utils/appointment-page-size';
import { AgendaPage } from './agenda-page';
import { createAgendaDateRule } from './agenda-date-policy';
import { ResourcesPage, type ResourceKind } from './resources-page';
import { allowedActions, clinicLocalInput, clinicLocalToIso, normalizePrice } from './admin-format';

const token = 'a'.repeat(64);
const stamp = '2026-11-26T12:00:00.000Z';
const service: Service = { id: 'service-1', name: 'Podologia', description: null, durationMinutes: 60, price: '120.00', isActive: true, createdAt: stamp, updatedAt: stamp };
const hours: BusinessHours = { id: 'hours-1', weekday: 1, opensAt: '08:00', closesAt: '12:00', isActive: true, createdAt: stamp, updatedAt: stamp };
const block: BlockedPeriod = { id: 'block-1', title: 'Recesso', description: null, startsAt: '2026-12-25T03:00:00.000Z', endsAt: '2026-12-26T03:00:00.000Z', isActive: true, createdAt: stamp, updatedAt: stamp };
const item: AppointmentDetails = { id: 'appointment-1', serviceId: service.id, customerId: 'customer-1', startsAt: new Date(Date.now() + 3600000).toISOString(), endsAt: new Date(Date.now() + 7200000).toISOString(), status: 'PENDING', priceSnapshot: service.price, durationSnapshot: 60, serviceName: service.name, customerName: 'Cliente Teste', customerPhone: '43999999999', createdAt: stamp, updatedAt: stamp };
const page = (appointments: AppointmentDetails[]) => ({ appointments, pagination: { page: 1, limit: 20, total: appointments.length, totalPages: appointments.length ? 1 : 0 } });

describe('Administrative workflows', () => {
  let http: HttpTestingController;
  let route: { snapshot: { data: { resource: ResourceKind } } };
  beforeEach(async () => {
    route = { snapshot: { data: { resource: 'services' } } };
    await TestBed.configureTestingModule({ imports: [AgendaPage, ResourcesPage], providers: [provideHttpClient(withInterceptors([apiInterceptor])), provideHttpClientTesting(), { provide: ActivatedRoute, useValue: route }] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  function management(kind: ResourceKind, response: object) {
    route.snapshot.data.resource = kind;
    const fixture = TestBed.createComponent(ResourcesPage);
    const endpoint = '/api/admin/' + (kind === 'hours' ? 'business-hours' : kind === 'blocks' ? 'blocked-periods' : 'services');
    http.expectOne(endpoint).flush(response); fixture.detectChanges();
    return fixture;
  }
  function agenda(items = [item]) {
    const fixture = TestBed.createComponent(AgendaPage);
    http.expectOne('/api/admin/business-hours').flush({ businessHours: [hours] });
    http.expectOne('/api/admin/blocked-periods').flush({ blockedPeriods: [] });
    http.expectOne(req => req.url === '/api/admin/appointments' && req.params.get('date') === clinicDateKey() && req.params.get('sort') === 'priority' && req.params.get('limit') === String(appointmentPageSize(window.innerWidth, window.innerHeight, 'admin')) && req.params.get('groupedColumns') === (appointmentColumns(window.innerWidth, 'admin')?.toString() ?? null)).flush(page(items));
    flushCalendar(items.map(a => clinicDateKey(new Date(a.startsAt))));
    fixture.detectChanges(); return fixture;
  }
  function flushCalendar(dates: string[]) {
    const req = http.expectOne(r => r.url === '/api/admin/appointments/calendar');
    req.flush({ from: req.request.params.get('from'), to: req.request.params.get('to'), timezone: 'America/Sao_Paulo', days: dates.map(date => ({ date, count: 1 })) });
  }
  function csrf() { http.expectOne(CSRF_URL).flush({ csrfToken: token }); }

  it('uses primary confirmation and outlined secondary cancellation for pending cards', () => {
    const fixture = agenda([item, { ...item, id: 'confirmed', status: 'CONFIRMED' }]);
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('.appointment-card');
    const pendingActions = cards[0].querySelectorAll('.card-actions button');
    expect(Array.from(pendingActions, button => button.textContent?.trim())).toEqual(['Confirmar', 'Cancelar']);
    expect(pendingActions[0].getAttribute('data-variant')).toBe('primary');
    expect(pendingActions[1].getAttribute('data-variant')).toBe('secondary');
    const confirmedActions = cards[1].querySelectorAll('.card-actions button');
    expect(confirmedActions).toHaveLength(1);
    expect(confirmedActions[0].textContent?.trim()).toBe('Cancelar');
    expect(cards[0].querySelectorAll('.meta-line')).toHaveLength(4);
    expect(cards[0].querySelector('.card-link')?.getAttribute('href')).toBe('https://wa.me/5543999999999');
  });
  it('loads an empty service catalogue and creates a service with a normalized decimal price', () => {
    const fixture = management('services', { services: [] }); const component = fixture.componentInstance;
    expect(fixture.nativeElement.textContent).toContain('Nenhum registro cadastrado');
    component.start(); Object.assign(component.draft, { name: ' Podologia ', price: '120,5', duration: 60 });
    component.save(); csrf();
    const req = http.expectOne('/api/admin/services'); expect(req.request.method).toBe('POST'); expect(req.request.headers.get(CSRF_HEADER)).toBe(token);
    expect(req.request.body).toEqual({ name: 'Podologia', description: null, price: '120.50', durationMinutes: 60 });
    req.flush({ service: { ...service, price: '120.50' } }, { status: 201, statusText: 'Created' });
    http.expectOne('/api/admin/services').flush({ services: [{ ...service, price: '120.50' }] });
    fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('Podologia'); expect(component.editing()).toBe(false);
  });
  it('edits and deactivates a service through PATCH, never DELETE', () => {
    const fixture = management('services', { services: [service] }); const component = fixture.componentInstance;
    component.start(service); component.draft.isActive = false; component.save(); csrf();
    const req = http.expectOne('/api/admin/services/service-1'); expect(req.request.method).toBe('PATCH'); expect(req.request.body.isActive).toBe(false);
    req.flush({ service: { ...service, isActive: false } }); http.expectOne('/api/admin/services').flush({ services: [{ ...service, isActive: false }] });
    fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('Inativo');
  });
  it('rejects invalid service input without sending any request', () => {
    const component = management('services', { services: [] }).componentInstance;
    component.start(); Object.assign(component.draft, { name: 'A', duration: 0, price: '-1' }); component.save();
    expect(Object.keys(component.fieldErrors()).length).toBeGreaterThan(0); http.expectNone(CSRF_URL);
  });
  it('creates a weekday period with local HH:mm values and prevents repeated submission', () => {
    const component = management('hours', { businessHours: [] }).componentInstance;
    component.start(); Object.assign(component.draft, { weekday: 1, opensAt: '08:00', closesAt: '12:00' }); component.save(); component.save(); csrf();
    const req = http.expectOne('/api/admin/business-hours'); expect(req.request.method).toBe('POST'); expect(req.request.body).toEqual({ weekday: 1, opensAt: '08:00', closesAt: '12:00' });
    req.flush({ businessHours: hours }); http.expectOne('/api/admin/business-hours').flush({ businessHours: [hours] });
    expect(component.items()).toEqual([hours]);
  });
  it('rejects an inverted weekday period and retains a valid draft on overlap conflict', () => {
    const component = management('hours', { businessHours: [hours] }).componentInstance;
    component.start(); component.draft.closesAt = '07:00'; component.save(); expect(Object.keys(component.fieldErrors()).length).toBeGreaterThan(0); http.expectNone(CSRF_URL);
    component.draft.closesAt = '10:00'; component.save(); csrf();
    http.expectOne('/api/admin/business-hours').flush({ error: { code: 'BUSINESS_HOURS_CONFLICT' } }, { status: 409, statusText: 'Conflict' });
    expect(component.editing()).toBe(true); expect(component.draft.closesAt).toBe('10:00'); expect(component.formError()).not.toBe('');
  });
  it('updates and reactivates an existing weekday period', () => {
    const inactive = { ...hours, isActive: false };
    const component = management('hours', { businessHours: [inactive] }).componentInstance;
    component.start(inactive); component.draft.isActive = true; component.draft.opensAt = '09:00'; component.save(); csrf();
    const req = http.expectOne('/api/admin/business-hours/hours-1'); expect(req.request.method).toBe('PATCH'); expect(req.request.body).toEqual({ weekday: 1, opensAt: '09:00', closesAt: '12:00', isActive: true });
    req.flush({ businessHours: { ...hours, opensAt: '09:00' } }); http.expectOne('/api/admin/business-hours').flush({ businessHours: [{ ...hours, opensAt: '09:00' }] });
  });
  it('creates a blocked period from clinic-local times, not the device timezone', () => {
    const component = management('blocks', { blockedPeriods: [] }).componentInstance;
    component.start(); component.setBlockMode('period'); Object.assign(component.draft, { name: 'Recesso', startsAt: '2026-12-25T00:00', endsAt: '2026-12-26T00:00' }); component.save(); csrf();
    const req = http.expectOne('/api/admin/blocked-periods'); expect(req.request.method).toBe('POST'); expect(req.request.body).toEqual({ title: 'Recesso', description: null, startsAt: block.startsAt, endsAt: block.endsAt });
    req.flush({ blockedPeriod: block }); http.expectOne('/api/admin/blocked-periods').flush({ blockedPeriods: [block] });
  });
  it('preserves timestamp precision when editing unchanged blocked period times', () => {
    const precise = { ...block, startsAt: '2026-12-25T03:00:15.123Z' };
    const component = management('blocks', { blockedPeriods: [precise] }).componentInstance;
    component.start(precise); component.draft.isActive = false; component.save(); csrf();
    const req = http.expectOne('/api/admin/blocked-periods/block-1'); expect(req.request.method).toBe('PATCH'); expect(req.request.body.startsAt).toBe(precise.startsAt); expect(req.request.body.isActive).toBe(false);
    req.flush({ blockedPeriod: { ...precise, isActive: false } }); http.expectOne('/api/admin/blocked-periods').flush({ blockedPeriods: [{ ...precise, isActive: false }] });
  });
  it('does not retry an uncertain create and refreshes the current records', () => {
    const component = management('services', { services: [] }).componentInstance;
    component.start(); Object.assign(component.draft, { name: 'Podologia', price: '120' }); component.save(); csrf();
    http.expectOne('/api/admin/services').flush({}, { status: 503, statusText: 'Unavailable' });
    http.expectOne(req => req.url === '/api/admin/services' && req.method === 'GET').flush({ services: [service] });
    expect(component.editing()).toBe(false); expect(component.items()).toEqual([service]); http.expectNone(req => req.method === 'POST');
  });
  it('queries the agenda by date, status and page, including all dates', () => {
    const component = agenda().componentInstance; component.setStatus('PENDING');
    http.expectOne(req => req.url === '/api/admin/appointments' && req.params.get('status') === 'PENDING' && req.params.get('date') === clinicDateKey()).flush(page([item]));
    component.setDate(''); http.expectOne(req => req.url === '/api/admin/appointments' && !req.params.has('date')).flush(page([item]));
    component.load(2); http.expectOne(req => req.url === '/api/admin/appointments' && req.params.get('page') === '2').flush({ appointments: [item], pagination: { page: 2, limit: 20, total: 21, totalPages: 2 } });
    expect(component.pagination()?.page).toBe(2);
  });
  it('confirms an appointment only after explicit confirmation and refreshes the agenda', () => {
    const component = agenda().componentInstance; component.choose(item, 'CONFIRMED'); http.expectNone(CSRF_URL);
    component.confirm(item); component.confirm(item); csrf();
    const req = http.expectOne('/api/admin/appointments/appointment-1/status'); expect(req.request.method).toBe('PATCH'); expect(req.request.body).toEqual({ status: 'CONFIRMED' });
    req.flush({ appointment: { ...item, status: 'CONFIRMED' } }); http.expectOne(req => req.url === '/api/admin/appointments').flush(page([{ ...item, status: 'CONFIRMED' }]));
    expect(component.items()[0].status).toBe('CONFIRMED');
  });
  it('allows cancellation of an ended pending appointment and refreshes on conflict', () => {
    const ended: AppointmentDetails = { ...item, endsAt: stamp }; const component = agenda([ended]).componentInstance;
    component.choose(ended, 'CANCELLED'); component.confirm(ended); csrf();
    const req = http.expectOne('/api/admin/appointments/appointment-1/status'); expect(req.request.body).toEqual({ status: 'CANCELLED' });
    req.flush({ error: { code: 'INVALID_APPOINTMENT_STATUS_TRANSITION' } }, { status: 409, statusText: 'Conflict' });
    http.expectOne(req => req.url === '/api/admin/appointments').flush(page([{ ...ended, status: 'CANCELLED' }])); expect(component.selection()).toBeNull();
  });
  it('permits completion only for an ended confirmed appointment', () => {
    const ended: AppointmentDetails = { ...item, status: 'CONFIRMED', endsAt: stamp }; const component = agenda([ended]).componentInstance;
    component.choose(ended, 'COMPLETED'); component.confirm(ended); csrf();
    const req = http.expectOne('/api/admin/appointments/appointment-1/status'); expect(req.request.body).toEqual({ status: 'COMPLETED' });
    req.flush({ appointment: { ...ended, status: 'COMPLETED' } }); http.expectOne(req => req.url === '/api/admin/appointments').flush(page([{ ...ended, status: 'COMPLETED' }]));
    expect(allowedActions({ ...ended, status: 'COMPLETED' })).toEqual([]); expect(allowedActions({ ...item, status: 'CONFIRMED' })).toEqual(['CANCELLED']);
  });
  it('creates two weekdays with a lunch interval through four sequential writes', () => {
    const component = management('hours', { businessHours: [] }).componentInstance;
    component.start(); component.toggleDay(2); component.lunch.set(true); component.draft.closesAt = '18:00'; component.save(); csrf();
    const periods = [{weekday:1, opensAt:'08:00', closesAt:'12:00'}, {weekday:1, opensAt:'13:00', closesAt:'18:00'}, {weekday:2, opensAt:'08:00', closesAt:'12:00'}, {weekday:2, opensAt:'13:00', closesAt:'18:00'}];
    for (const [index, period] of periods.entries()) {
      const req = http.expectOne('/api/admin/business-hours'); expect(req.request.body).toEqual(period);
      req.flush({businessHours:{...hours,...period,id:`period-${index}`}});
    }
    http.expectOne('/api/admin/business-hours').flush({businessHours:[]}); expect(component.editing()).toBe(false);
  });
  it('stops a batch after an overlap and reports confirmed writes without retrying', () => {
    const component = management('hours', { businessHours: [] }).componentInstance;
    component.start(); component.toggleDay(2); component.toggleDay(3); component.save(); csrf();
    http.expectOne('/api/admin/business-hours').flush({businessHours:hours});
    http.expectOne('/api/admin/business-hours').flush({error:{code:'BUSINESS_HOURS_CONFLICT'}},{status:409,statusText:'Conflict'});
    http.expectOne(req=>req.url==='/api/admin/business-hours' && req.method==='GET').flush({businessHours:[hours]});
    expect(component.batchNotice()).toContain('1 de 3'); expect(component.items()).toEqual([hours]); http.expectNone(req=>req.method==='POST');
  });
  it('copies a same-day blocked interval to explicit additional dates', () => {
    const component = management('blocks',{blockedPeriods:[]}).componentInstance;
    component.start(); Object.assign(component.draft,{name:'Pausa',startsAt:'2026-12-25T12:00',endsAt:'2026-12-25T13:00'}); component.extraDate='2026-12-26';component.addExtraDate();component.save();csrf();
    const first=http.expectOne('/api/admin/blocked-periods');expect(first.request.body.startsAt).toBe('2026-12-25T15:00:00.000Z');first.flush({blockedPeriod:block});
    const second=http.expectOne('/api/admin/blocked-periods');expect(second.request.body.startsAt).toBe('2026-12-26T15:00:00.000Z');expect(second.request.body.endsAt).toBe('2026-12-26T16:00:00.000Z');second.flush({blockedPeriod:block});
    http.expectOne('/api/admin/blocked-periods').flush({blockedPeriods:[]});
  });
  it('reports only the missing block title when its date and hours are valid', () => {
    const component = management('blocks',{blockedPeriods:[]}).componentInstance;
    component.start(); Object.assign(component.draft,{startsAt:'2026-12-25T08:00',endsAt:'2026-12-25T18:00'}); component.save();
    expect(component.fieldErrors()).toEqual({name:'Informe o título do bloqueio.'}); expect(component.formError()).toBe(''); http.expectNone(CSRF_URL);
  });
  it('creates a full-day block with exclusive next-day midnight in clinic time', () => {
    const component = management('blocks',{blockedPeriods:[]}).componentInstance;
    component.start(); component.setBlockMode('day'); component.setBlockPart('startsAt','date','2026-12-25'); component.draft.name='Recesso'; component.save(); csrf();
    const req=http.expectOne('/api/admin/blocked-periods'); expect(req.request.body.startsAt).toBe(block.startsAt); expect(req.request.body.endsAt).toBe(block.endsAt); req.flush({blockedPeriod:block}); http.expectOne('/api/admin/blocked-periods').flush({blockedPeriods:[block]});
  });
  it('synchronizes the end date for a single-day block', () => {
    const component = management('blocks',{blockedPeriods:[]}).componentInstance;
    component.start(); component.setBlockPart('startsAt','date','2026-12-25'); expect(component.draft.endsAt).toBe('2026-12-25T18:00');
  });
  it('marks days containing appointments regardless of current date or status filter', () => {
    const fixture = TestBed.createComponent(AgendaPage);
    http.expectOne('/api/admin/business-hours').flush({ businessHours: [hours] });
    http.expectOne('/api/admin/blocked-periods').flush({ blockedPeriods: [] });
    http.expectOne(req=>req.url==='/api/admin/appointments' && req.params.get('date')===clinicDateKey()).flush(page([]));
    const sunday = addCalendarDays(clinicDateKey(), (7 - new Date(clinicDateKey() + 'T00:00:00Z').getUTCDay()) % 7);
    flushCalendar([sunday]);
    expect(fixture.componentInstance.markedDates().has(sunday)).toBe(true);
    expect(fixture.componentInstance.dateRule()(sunday)).toEqual({ kind: 'closed', disabled: false });
    expect(fixture.componentInstance.dateRule()(addCalendarDays(sunday, 7))).toEqual({ kind: 'closed', disabled: true });
  });
  it('classifies closed and fully blocked days without hiding registered appointments', () => {
    const monday = '2026-11-30';
    const morning: BusinessHours = { ...hours, opensAt: '08:00', closesAt: '12:00' };
    const afternoon: BusinessHours = { ...hours, id: 'afternoon', opensAt: '13:00', closesAt: '18:00' };
    const first: BlockedPeriod = { ...block, startsAt: '2026-11-30T11:00:00Z', endsAt: '2026-11-30T15:00:00Z' };
    const second: BlockedPeriod = { ...block, id: 'second', startsAt: '2026-11-30T16:00:00Z', endsAt: '2026-11-30T18:00:00Z' };
    const third: BlockedPeriod = { ...block, id: 'third', startsAt: '2026-11-30T18:00:00Z', endsAt: '2026-11-30T21:00:00Z' };
    const periods = [morning, afternoon];
    expect(createAgendaDateRule(periods, [first, second], new Set(), true)(monday)).toBeNull();
    expect(createAgendaDateRule(periods, [first, second, third], new Set(), true)(monday)).toEqual({ kind: 'blocked', disabled: true });
    expect(createAgendaDateRule(periods, [first, second, third], new Set([monday]), true)(monday)).toEqual({ kind: 'blocked', disabled: false });
    expect(createAgendaDateRule(periods, [], new Set(), true)('2026-11-29')).toEqual({ kind: 'closed', disabled: true });
    expect(createAgendaDateRule(periods, [], new Set(['2026-11-29']), true)('2026-11-29')).toEqual({ kind: 'closed', disabled: false });
    expect(createAgendaDateRule(periods, [first, second, { ...third, isActive: false }], new Set(), true)(monday)).toBeNull();
    expect(createAgendaDateRule(periods, [], new Set(), false)('2026-11-29')).toEqual({ kind: 'closed', disabled: false });
  });
  it('keeps an unmarked day accessible until the appointment index is complete', () => {
    const fixture = TestBed.createComponent(AgendaPage);
    const component = fixture.componentInstance;
    http.expectOne('/api/admin/business-hours').flush({ businessHours: [hours] });
    http.expectOne('/api/admin/blocked-periods').flush({ blockedPeriods: [] });
    http.expectOne(req => req.url === '/api/admin/appointments' && req.params.has('date')).flush(page([]));
    expect(component.dateRule()('2026-11-29')?.disabled).toBe(false);
    http.expectOne(req => req.url === '/api/admin/appointments/calendar').flush({}, {status:503,statusText:'Unavailable'});
    expect(component.markerNotice()).toContain('incompletos');
    expect(component.dateRule()('2026-11-29')?.disabled).toBe(false);
  });
  it('does not disable dates when the schedule read fails', () => {
    const fixture = TestBed.createComponent(AgendaPage);
    const component = fixture.componentInstance;
    const hoursRequest = http.expectOne('/api/admin/business-hours');
    const blocksRequest = http.expectOne('/api/admin/blocked-periods');
    hoursRequest.flush({ businessHours: [hours] });
    blocksRequest.flush({}, { status: 503, statusText: 'Unavailable' });
    flushCalendar([]);
    http.expectOne(req => req.url === '/api/admin/appointments' && req.params.has('date')).flush(page([]));
    expect(component.dateRule()('2026-11-29')).toBeNull();
    expect(component.scheduleNotice()).toContain('Todas as datas');
  });
  it('combines search with date and status and requests server priority ordering', async () => {
    const component = agenda().componentInstance;
    component.setSearch('  Cliente  ');
    await new Promise(resolve => setTimeout(resolve, 330));
    const req = http.expectOne(r => r.url === '/api/admin/appointments' && r.params.get('search') === 'Cliente');
    expect(req.request.params.get('sort')).toBe('priority');
    expect(req.request.params.get('date')).toBe(clinicDateKey());
    req.flush(page([item]));
    component.setStatus('PENDING');
    http.expectOne(r => r.url === '/api/admin/appointments' && r.params.get('search') === 'Cliente' && r.params.get('status') === 'PENDING').flush(page([item]));
  });
  it('normalizes prices and rejects invalid or nonexistent clinic-local timestamps', () => {
    expect(normalizePrice('0')).toBe('0.00'); expect(normalizePrice('123,45')).toBe('123.45'); expect(normalizePrice('1.234,56')).toBeNull();
    expect(clinicLocalInput(block.startsAt)).toBe('2026-12-25T00:00'); expect(clinicLocalToIso('2026-12-25T00:00')).toBe(block.startsAt);
    expect(clinicLocalToIso('2026-02-30T10:00')).toBeNull(); expect(clinicLocalToIso('2018-11-04T00:30')).toBeNull();
  });
});
