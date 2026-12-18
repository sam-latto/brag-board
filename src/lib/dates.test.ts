import { describe, expect, it } from 'vitest';
import { addDays, fromDay, localDay, relativeDayName, shortDate, timeOfDay } from './dates';

describe('localDay / fromDay', () => {
  it('formats a local date with padding', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('uses the local day, not UTC, late at night', () => {
    expect(localDay(new Date(2026, 11, 17, 23, 30))).toBe('2026-12-17');
  });

  it('round-trips', () => {
    expect(localDay(fromDay('2026-12-17'))).toBe('2026-12-17');
    expect(fromDay('2026-12-17').getHours()).toBe(0);
  });
});

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('is not thrown off by daylight saving changes', () => {
    // Spans both US DST changes in 2026.
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02');
  });

  it('with zero returns the same day', () => {
    expect(addDays('2026-12-17', 0)).toBe('2026-12-17');
  });
});

describe('relativeDayName', () => {
  it('names today and yesterday', () => {
    expect(relativeDayName('2026-12-17', '2026-12-17')).toBe('Today');
    expect(relativeDayName('2026-12-16', '2026-12-17')).toBe('Yesterday');
    expect(relativeDayName('2026-12-31', '2027-01-01')).toBe('Yesterday');
  });

  it('uses a weekday name for older days', () => {
    const expected = new Date(2026, 11, 14).toLocaleDateString(undefined, { weekday: 'long' });
    expect(relativeDayName('2026-12-14', '2026-12-17')).toBe(expected);
  });
});

describe('shortDate and timeOfDay', () => {
  it('formats with the local settings', () => {
    expect(shortDate('2026-12-17')).toBe(
      new Date(2026, 11, 17).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
    );
    const iso = new Date(2026, 11, 17, 7, 42).toISOString();
    expect(timeOfDay(iso)).toBe(
      new Date(2026, 11, 17, 7, 42).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    );
  });
});
