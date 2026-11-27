import { TestBed } from '@angular/core/testing';
import { CalendarPicker, monthDays, validDateKey } from './calendar-picker';
import { shiftTime } from '../time-picker/time-picker';

describe('Scheduling controls', () => {
  it('handles month boundaries and leap years using UTC date keys', () => {
    expect(monthDays('2028-02').filter(Boolean)).toHaveLength(29);
    expect(monthDays('2026-11')[0]).toBe('2026-11-01');
    expect(validDateKey('2026-02-30')).toBe(false);
  });
  it('honors inclusive date constraints and never emits a disabled day', () => {
    const fixture=TestBed.createComponent(CalendarPicker); fixture.componentRef.setInput('value','2026-11-27'); fixture.componentRef.setInput('min','2026-11-27');fixture.componentRef.setInput('max','2026-11-30');fixture.detectChanges();
    const values:string[]=[];fixture.componentInstance.valueChange.subscribe(v=>values.push(v));fixture.componentInstance.choose('2026-11-26');fixture.componentInstance.choose('2026-11-30');fixture.componentInstance.choose('2026-12-01');expect(values).toEqual(['2026-11-30']);
  });
  it('skips unavailable days in both directions and rejects manual input', () => {
    const fixture = TestBed.createComponent(CalendarPicker);
    fixture.componentRef.setInput('value', '2026-11-28');
    fixture.componentRef.setInput('dateRule', (day: string) => day === '2026-11-29' ? { kind: 'closed', disabled: true } : null);
    fixture.detectChanges();
    const calendar = fixture.componentInstance;
    const values: string[] = [];
    calendar.valueChange.subscribe(value => values.push(value));
    expect(calendar.next()).toBe('2026-11-30');
    calendar.manual('29/11/2026');
    expect(calendar.manualError()).toBe('Não há expediente nesta data.');
    calendar.choose('2026-11-29');
    calendar.shift(1);
    expect(values).toEqual(['2026-11-30']);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button[aria-label="29/11/2026 – sem expediente"]');
    expect(button.disabled).toBe(true);
    fixture.componentRef.setInput('value', '2026-11-30');
    fixture.detectChanges();
    expect(calendar.previous()).toBe('2026-11-28');
  });
  it('adjusts time by five minutes without crossing midnight', () => {expect(shiftTime('08:55',5)).toBe('09:00');expect(shiftTime('00:00',-5)).toBe('00:00');expect(shiftTime('23:58',5)).toBe('23:59');});
});
