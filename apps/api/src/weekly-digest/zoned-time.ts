/**
 * Just enough time-zone arithmetic for the digest, on Intl (no date library
 * in the API): a moment's local date and time in an IANA zone, and the
 * instant a local midnight falls on, daylight saving included.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export interface LocalParts {
  year: number;
  /** 1–12. */
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

/** The wall-clock date and time of `at` in `timeZone`. */
export function localParts(at: Date, timeZone: string): LocalParts {
  let fmt = partsFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'short',
      hourCycle: 'h23',
    });
    partsFormatters.set(timeZone, fmt);
  }
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    fmt.formatToParts(at).find((p) => p.type === type)?.value ?? '';
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    weekday: WEEKDAYS[get('weekday')] ?? 0,
  };
}

/** How far `timeZone` is ahead of UTC at `at`, in ms. */
function offsetMs(at: Date, timeZone: string): number {
  const p = localParts(at, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(at.getTime() / 60_000) * 60_000;
}

/**
 * The instant a local wall-clock hour falls on, on a calendar date (`civil`
 * is that date at UTC midnight). Midnight unless `hour` says otherwise.
 */
export function zonedMidnight(civil: Date, timeZone: string, hour = 0): Date {
  const guess = civil.getTime() + hour * 60 * 60 * 1000;
  let at = guess - offsetMs(new Date(guess), timeZone);
  // Once more at the result: the offset can differ across a DST change.
  at = guess - offsetMs(new Date(at), timeZone);
  return new Date(at);
}

/** A local calendar date as a UTC-midnight Date (for date-only arithmetic). */
export function civilDate(at: Date, timeZone: string): Date {
  const p = localParts(at, timeZone);
  return new Date(Date.UTC(p.year, p.month - 1, p.day));
}

export function addCivilDays(civil: Date, days: number): Date {
  return new Date(civil.getTime() + days * DAY_MS);
}

/** ISO 8601 week of a calendar date: "2026-W49". */
export function isoWeekKey(civil: Date): string {
  const d = new Date(civil.getTime());
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum); // the Thursday decides the year
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / DAY_MS + 1) / 7);
  return `${String(d.getUTCFullYear())}-W${String(week).padStart(2, '0')}`;
}

/** Format an instant in a zone, e.g. `{ weekday: 'short', hour: '2-digit' }`. */
export function formatIn(at: Date, timeZone: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, ...options }).format(at);
}

/** A calendar date (UTC midnight) as "30 Nov" / "6 Dec 2026". */
export function formatCivil(civil: Date, withYear: boolean): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  }).format(civil);
}
