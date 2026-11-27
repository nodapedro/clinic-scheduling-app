import { brazilianWhatsAppHref, formatPhone } from './format-phone';

describe('formatPhone', () => {
  it('formats a Brazilian mobile number with a separate ninth digit', () => {
    expect(formatPhone('43912345678')).toBe('(43) 9 1234-5678');
  });
  it('formats a Brazilian landline', () => {
    expect(formatPhone('4333334444')).toBe('(43) 3333-4444');
  });
  it('preserves an explicitly Brazilian international mobile prefix', () => {
    expect(formatPhone('+5543912345678')).toBe('+55 (43) 9 1234-5678');
  });
  it('formats an already punctuated Brazilian landline with country code', () => {
    expect(formatPhone('+55 (43) 3333-4444')).toBe('+55 (43) 3333-4444');
  });
  it('preserves international numbers whose numbering plan is not known', () => {
    expect(formatPhone('+12025550123')).toBe('+12025550123');
    expect(formatPhone('5543912345678')).toBe('5543912345678');
  });
  it('preserves unexpected values instead of inventing digits', () => {
    expect(formatPhone('unknown')).toBe('unknown');
    expect(formatPhone('')).toBe('');
  });
});

describe('brazilianWhatsAppHref', () => {
  it('normalizes national and international Brazilian numbers', () => {
    expect(brazilianWhatsAppHref('(43) 9 1234-5678')).toBe('https://wa.me/5543912345678');
    expect(brazilianWhatsAppHref('+55 (43) 9 1234-5678')).toBe('https://wa.me/5543912345678');
    expect(brazilianWhatsAppHref('5543912345678')).toBe('https://wa.me/5543912345678');
  });
  it('does not turn unsupported or invalid phone numbers into links', () => {
    expect(brazilianWhatsAppHref('+12025550123')).toBeNull();
    expect(brazilianWhatsAppHref('unknown')).toBeNull();
  });
});
