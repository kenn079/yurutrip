import { describe, expect, it } from 'vitest';
import { formatDateRange, formatLocalDate, generateTripDates, parseLocalDate } from '../utils/date';

describe('date utils', () => {
  it('generates exact 13 days for 2026-01-21 to 2026-02-02 without timezone drift', () => {
    const dates = generateTripDates('2026-01-21', '2026-02-02');
    expect(dates).toHaveLength(13);
    expect(dates[0]).toEqual({ fullDate: '2026-01-21', dayDisplay: '1/21', weekday: '三' });
    expect(dates[12]).toEqual({ fullDate: '2026-02-02', dayDisplay: '2/2', weekday: '一' });
  });

  it('formats same-year and cross-year date ranges cleanly', () => {
    expect(formatDateRange('2026-01-21', '2026-02-02')).toBe('2026/01/21 - 02/02');
    expect(formatDateRange('2026-12-30', '2027-01-03')).toBe('2026/12/30 - 2027/01/03');
  });

  it('falls back to today for invalid or out-of-range date strings', () => {
    const today = formatLocalDate(new Date());
    expect(formatLocalDate(parseLocalDate('--'))).toBe(today);
    expect(formatLocalDate(parseLocalDate('2026--01'))).toBe(today);
    expect(formatLocalDate(parseLocalDate('2026-02-31'))).toBe(today);
    expect(formatLocalDate(parseLocalDate('2026-13-01'))).toBe(today);
    expect(formatLocalDate(parseLocalDate(''))).toBe(today);
  });

  it('clamps reversed ranges to a single day', () => {
    const dates = generateTripDates('2026-05-10', '2026-05-05');
    expect(dates).toHaveLength(1);
    expect(dates[0].fullDate).toBe('2026-05-10');
  });
});
