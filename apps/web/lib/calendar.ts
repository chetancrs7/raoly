import type { CalendarEvent } from '@pm/shared';
import {
  addDays,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

export type CalendarViewMode = 'week' | 'month' | 'list';

/** Weeks start on Monday, as in Views.html. */
export const WEEK_STARTS_ON = 1 as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-02" from the URL → a local Date, or today. */
export function parseDayParam(v: string | null | undefined, today = new Date()): Date {
  if (!v || !DAY.test(v)) return startOfDay(today);
  const d = parseISO(v);
  return isValid(d) ? d : startOfDay(today);
}

export const dayKey = (d: Date) => format(d, 'yyyy-MM-dd');

/** The days a view shows: Mon–Sun, whole weeks around the month, or the month (list). */
export function visibleDays(view: CalendarViewMode, anchor: Date): Date[] {
  if (view === 'list') {
    const days: Date[] = [];
    for (let d = startOfMonth(anchor); d <= endOfMonth(anchor); d = addDays(d, 1)) days.push(d);
    return days;
  }
  const first =
    view === 'week'
      ? startOfWeek(anchor, { weekStartsOn: WEEK_STARTS_ON })
      : startOfWeek(startOfMonth(anchor), { weekStartsOn: WEEK_STARTS_ON });
  const last =
    view === 'week'
      ? endOfWeek(anchor, { weekStartsOn: WEEK_STARTS_ON })
      : endOfWeek(endOfMonth(anchor), { weekStartsOn: WEEK_STARTS_ON });
  const days: Date[] = [];
  for (let d = startOfDay(first); d <= last; d = addDays(d, 1)) days.push(d);
  return days;
}

/**
 * The API range for those days, a day wider each side: all-day events are
 * stored at midnight UTC, which is the day before or after in some zones.
 * The exact day is decided here, client side.
 */
export function queryRange(days: Date[]): { from: string; to: string } {
  const first = days[0] ?? new Date();
  const last = days.at(-1) ?? first;
  return {
    from: addDays(startOfDay(first), -1).toISOString(),
    to: addDays(endOfDay(last), 1).toISOString(),
  };
}

/** All-day events name UTC dates; their end date is exclusive. */
function allDaySpan(ev: CalendarEvent): { first: string; endExclusive: string } {
  return { first: ev.startsAt.slice(0, 10), endExclusive: ev.endsAt.slice(0, 10) };
}

/** Whether the event is on that local day (all-day by date, timed by overlap). */
export function occursOn(ev: CalendarEvent, day: Date): boolean {
  if (ev.isAllDay) {
    const key = dayKey(day);
    const { first, endExclusive } = allDaySpan(ev);
    return key >= first && (key < endExclusive || (endExclusive <= first && key === first));
  }
  const start = parseISO(ev.startsAt).getTime();
  const end = parseISO(ev.endsAt).getTime();
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(startOfDay(day), 1).getTime();
  return start < dayEnd && (end > dayStart || (end === start && start >= dayStart));
}

/** "09:30–10:00", "From 22:00" (runs past midnight), "Until 01:00" or "All day". */
export function timeLabel(ev: CalendarEvent, day: Date): string {
  if (ev.isAllDay) return 'All day';
  const start = parseISO(ev.startsAt);
  const end = parseISO(ev.endsAt);
  const dayStart = startOfDay(day);
  const dayEnd = addDays(dayStart, 1);
  const startsToday = start >= dayStart;
  const endsToday = end <= dayEnd;
  if (startsToday && endsToday) {
    return end.getTime() === start.getTime()
      ? format(start, 'HH:mm')
      : `${format(start, 'HH:mm')}–${format(end, 'HH:mm')}`;
  }
  if (startsToday) return `From ${format(start, 'HH:mm')}`;
  if (endsToday) return `Until ${format(end, 'HH:mm')}`;
  return 'All day';
}

export interface PlacedEvent {
  event: CalendarEvent;
  /** Minutes from the day's start, clipped to the day. */
  top: number;
  height: number;
  lane: number;
  lanes: number;
}

/**
 * Timed events of one day, placed on a 24-hour column. Events that overlap
 * share the width: each cluster of overlapping events gets as many lanes as
 * it needs, and each event the first lane free at its start.
 */
export function layoutDay(events: CalendarEvent[], day: Date, minMinutes = 20): PlacedEvent[] {
  const dayStart = startOfDay(day).getTime();
  const items = events
    .filter((e) => !e.isAllDay && occursOn(e, day))
    .map((event) => {
      const start = Math.max(0, (parseISO(event.startsAt).getTime() - dayStart) / 60_000);
      const end = Math.min(24 * 60, (parseISO(event.endsAt).getTime() - dayStart) / 60_000);
      return { event, top: start, bottom: Math.max(end, start + minMinutes) };
    })
    .sort((a, b) => a.top - b.top || b.bottom - a.bottom);

  const placed: PlacedEvent[] = [];
  let cluster: (PlacedEvent & { bottom: number })[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster)
      placed.push({ event: c.event, top: c.top, height: c.height, lane: c.lane, lanes });
    cluster = [];
  };
  for (const it of items) {
    if (it.top >= clusterEnd) {
      flush();
      clusterEnd = -1;
    }
    const busy = new Set(cluster.filter((c) => c.bottom > it.top).map((c) => c.lane));
    let lane = 0;
    while (busy.has(lane)) lane++;
    cluster.push({
      event: it.event,
      top: it.top,
      height: it.bottom - it.top,
      bottom: it.bottom,
      lane,
      lanes: 1,
    });
    clusterEnd = Math.max(clusterEnd, it.bottom);
  }
  flush();
  return placed;
}

/** Events on a day, all-day first, then by start. */
export function eventsOn(events: CalendarEvent[], day: Date): CalendarEvent[] {
  return events
    .filter((e) => occursOn(e, day))
    .sort(
      (a, b) => Number(b.isAllDay) - Number(a.isAllDay) || a.startsAt.localeCompare(b.startsAt),
    );
}
