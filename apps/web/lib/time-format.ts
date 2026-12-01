import { format, parseISO } from 'date-fns';

/** 90 → "1h 30m", 45 → "45m", 120 → "2h", 0 → "0m". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${String(minutes)}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${String(h)}h` : `${String(h)}h ${String(m).padStart(2, '0')}m`;
}

/** Seconds → "00:42:18" (the design's clock; hours keep growing past 99). */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** 1 → "1 minute", 25 → "25 minutes". */
export function pluralMinutes(n: number): string {
  return `${String(n)} ${n === 1 ? 'minute' : 'minutes'}`;
}

/** Seconds → "25:00", "4:10"-style countdown ("1:05:00" from an hour up). */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${String(h)}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/**
 * "1h 30m", "1h30m", "1.5h", "90m", "90" (minutes) or "1:30" → minutes.
 * Null for anything else, or for zero. Never throws.
 */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s) return null;

  let minutes: number | null = null;
  const clock = /^(\d+):([0-5]\d)$/.exec(s);
  const units = /^(?:(\d+(?:\.\d+)?) ?h(?:rs?|ours?)?)? ?(?:(\d+) ?m(?:in(?:s|utes?)?)?)?$/.exec(s);
  if (clock) {
    minutes = Number(clock[1]) * 60 + Number(clock[2]);
  } else if (units) {
    // Unmatched groups are undefined at runtime (the type says string).
    const [, hours = '', mins = ''] = units as (string | undefined)[];
    if (hours !== '' || mins !== '') {
      minutes = Math.round(Number(hours || 0) * 60 + Number(mins || 0));
    }
  }
  if (minutes === null && /^\d+(\.\d+)?$/.test(s)) {
    minutes = Math.round(Number(s));
  }
  return minutes !== null && minutes > 0 ? minutes : null;
}

/** Local time "09:00" (24-hour, as in Time.html). */
export function formatTime(iso: string): string {
  return format(parseISO(iso), 'HH:mm');
}

/** "09:00–10:30" for an entry. */
export function formatRange(startedAt: string, endedAt: string | null): string {
  return endedAt ? `${formatTime(startedAt)}–${formatTime(endedAt)}` : formatTime(startedAt);
}

/** The entry's local calendar day, "2026-11-30", for grouping. */
export function localDayKey(iso: string): string {
  return format(parseISO(iso), 'yyyy-MM-dd');
}

/** "Mon, 30 Nov" for a day group header. */
export function formatDayHeader(dayKey: string): string {
  return format(parseISO(dayKey), 'EEE, d MMM');
}

/** Minutes → "5.0h" for the week chart labels; "—" for nothing. */
export function formatHoursShort(minutes: number): string {
  return minutes > 0 ? `${(minutes / 60).toFixed(1)}h` : '—';
}
