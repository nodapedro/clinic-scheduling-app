import { appointmentColumns, appointmentPageSize } from './appointment-page-size';

describe('Responsive appointment pagination', () => {
  it('uses ten records below the desktop breakpoint for both roles', () => {
    for (const width of [320, 390, 768, 1023]) {
      expect(appointmentPageSize(width, 800, 'customer')).toBe(10);
      expect(appointmentPageSize(width, 800, 'admin')).toBe(10);
      expect(appointmentColumns(width, 'customer')).toBeUndefined();
      expect(appointmentColumns(width, 'admin')).toBeUndefined();
    }
  });
  it('uses three full desktop rows and reports columns for mixed pages', () => {
    expect(appointmentPageSize(1024, 768, 'customer')).toBe(6);
    expect(appointmentPageSize(1280, 768, 'customer')).toBe(9);
    expect(appointmentPageSize(1280, 900, 'customer')).toBe(9);
    expect(appointmentPageSize(1024, 768, 'admin')).toBe(3);
    expect(appointmentPageSize(1280, 768, 'admin')).toBe(6);
    expect(appointmentPageSize(1440, 768, 'admin')).toBe(6);
    expect(appointmentPageSize(1600, 768, 'admin')).toBe(6);
    expect(appointmentPageSize(1920, 1080, 'admin')).toBe(9);
    expect(appointmentColumns(1280, 'customer')).toBe(3);
    expect(appointmentColumns(1600, 'admin')).toBe(2);
    expect(appointmentColumns(1680, 'admin')).toBe(3);
    expect(appointmentColumns(1279, 'customer')).toBe(2);
  });
});
