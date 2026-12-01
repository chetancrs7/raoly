import type { PomodoroStats, TimeEntry } from '@pm/shared';
import { format, parseISO, startOfDay, startOfWeek, subDays } from 'date-fns';

/** How far back the stats look; a streak can't be longer than this. */
export const STATS_WINDOW_DAYS = 30;

const dayKey = (d: Date) => format(d, 'yyyy-MM-dd');

/**
 * Counts from pomodoro entries, by the browser's local days. The streak is
 * the run of consecutive days with at least one pomodoro, ending today; a
 * day without one yet today doesn't break it (it ends yesterday instead), so
 * the streak isn't lost at 9am before the first session.
 */
export function computePomodoroStats(entries: TimeEntry[], now = new Date()): PomodoroStats {
  const todayStart = startOfDay(now).getTime();
  const weekStart = startOfWeek(now, { weekStartsOn: 1 }).getTime();

  let todayCount = 0;
  let weekCount = 0;
  let todayMinutes = 0;
  let last: number | null = null;
  const days = new Set<string>();

  for (const e of entries) {
    const started = parseISO(e.startedAt);
    const t = started.getTime();
    days.add(dayKey(started));
    if (t >= todayStart) {
      todayCount++;
      todayMinutes += e.durationMinutes;
    }
    if (t >= weekStart) weekCount++;
    if (last === null || t > last) last = t;
  }

  let streakDays = 0;
  for (let i = 0; i <= STATS_WINDOW_DAYS; i++) {
    if (days.has(dayKey(subDays(now, i)))) streakDays++;
    else if (i > 0) break; // today may still be empty
  }

  return {
    todayCount,
    weekCount,
    todayMinutes,
    streakDays,
    lastPomodoroAt: last === null ? null : new Date(last).toISOString(),
  };
}
