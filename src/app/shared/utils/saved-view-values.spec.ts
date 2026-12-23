import { decodeDateRange, encodeDateRange, readChoice, readSortOrder, readText } from './saved-view-values';

const fallback = { from: '2000-01-01', to: '2000-01-31' };

describe('saved view values', () => {
  it('stores month-to-date, last N days, or fixed dates', () => {
    expect(encodeDateRange({ from: '2026-12-01', to: '2026-12-20' }, '2026-12-20')).toEqual({ period: 'month-to-date' });
    expect(encodeDateRange({ from: '2026-12-13', to: '2026-12-20' }, '2026-12-20')).toEqual({ periodDays: 7 });
    expect(encodeDateRange({ from: '2026-11-01', to: '2026-11-30' }, '2026-12-20')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });

  it('rebuilds relative ranges from the current day', () => {
    expect(decodeDateRange({ period: 'month-to-date' }, '2027-02-14', fallback)).toEqual({ from: '2027-02-01', to: '2027-02-14' });
    expect(decodeDateRange({ periodDays: 7 }, '2027-01-03', fallback)).toEqual({ from: '2026-12-27', to: '2027-01-03' });
    expect(decodeDateRange({ from: '2026-11-01', to: '2026-11-30' }, '2027-01-03', fallback)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });

  it('falls back for malformed, inverted, or out-of-range dates', () => {
    expect(decodeDateRange({ from: 'kemarin', to: '2026-01-01' }, '2026-12-20', fallback)).toEqual(fallback);
    expect(decodeDateRange({ from: '2026-12-10', to: '2026-12-01' }, '2026-12-20', fallback)).toEqual(fallback);
    expect(decodeDateRange({ periodDays: -1 }, '2026-12-20', fallback)).toEqual(fallback);
    expect(decodeDateRange({ periodDays: 1.5 }, '2026-12-20', fallback)).toEqual(fallback);
    expect(decodeDateRange({ periodDays: 99999 }, '2026-12-20', fallback)).toEqual(fallback);
  });

  it('reads text, choices, and sort order defensively', () => {
    expect(readText({ q: '  abc ' }, 'q')).toBe('abc');
    expect(readText({ q: 5 }, 'q')).toBe('');
    expect(readText({ q: 'x'.repeat(50) }, 'q', 10)).toHaveLength(10);
    expect(readChoice({ s: 'total' }, 's', ['date', 'total'] as const, 'date')).toBe('total');
    expect(readChoice({ s: 'password' }, 's', ['date', 'total'] as const, 'date')).toBe('date');
    expect(readSortOrder({ sortOrder: 'desc' })).toBe('desc');
    expect(readSortOrder({ sortOrder: 'random' })).toBe('asc');
  });
});
