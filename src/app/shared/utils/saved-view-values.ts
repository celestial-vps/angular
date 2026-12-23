import { SavedViewConfiguration } from '../../core/data-access/saved-views-api.service';

/**
 * Helpers for reading saved-view configurations. Stored views can be old or edited by hand,
 * so every value is checked and falls back to a safe default instead of reaching page state as-is.
 */

const DAY_MS = 86_400_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PERIOD_DAYS = 3650;

export interface DateRange { from: string; to: string; }

export function readText(configuration: SavedViewConfiguration, key: string, maxLength = 200): string {
  const value = configuration[key];
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export function readChoice<T extends string>(configuration: SavedViewConfiguration, key: string, allowed: readonly T[], fallback: T): T {
  const value = configuration[key];
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? value as T : fallback;
}

export function readSortOrder(configuration: SavedViewConfiguration, key = 'sortOrder'): 'asc' | 'desc' {
  return configuration[key] === 'desc' ? 'desc' : 'asc';
}

const toTime = (day: string): number => Date.parse(`${day}T00:00:00Z`);
const toDay = (time: number): string => new Date(time).toISOString().slice(0, 10);
const monthStart = (today: string): string => `${today.slice(0, 7)}-01`;

/**
 * A range ending today is stored relative to today, so a saved or default view stays current:
 * the first of this month becomes "month to date", any other start becomes "last N days".
 * Every other range is stored as fixed dates.
 */
export function encodeDateRange(range: DateRange, today: string): SavedViewConfiguration {
  if (range.to === today && DATE_PATTERN.test(range.from) && range.from <= today) {
    if (range.from === monthStart(today)) return { period: 'month-to-date' };
    return { periodDays: Math.round((toTime(today) - toTime(range.from)) / DAY_MS) };
  }
  return { from: range.from, to: range.to };
}

export function decodeDateRange(configuration: SavedViewConfiguration, today: string, fallback: DateRange): DateRange {
  if (configuration['period'] === 'month-to-date') return { from: monthStart(today), to: today };
  const periodDays = configuration['periodDays'];
  if (typeof periodDays === 'number' && Number.isInteger(periodDays) && periodDays >= 0 && periodDays <= MAX_PERIOD_DAYS) {
    return { from: toDay(toTime(today) - periodDays * DAY_MS), to: today };
  }
  const from = readText(configuration, 'from', 10);
  const to = readText(configuration, 'to', 10);
  return DATE_PATTERN.test(from) && DATE_PATTERN.test(to) && from <= to ? { from, to } : fallback;
}
