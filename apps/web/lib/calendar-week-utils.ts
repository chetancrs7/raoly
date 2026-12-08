import type { CalendarEvent } from '@pm/shared';
import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

import { dayKey, WEEK_STARTS_ON } from './calendar';

/**
 * An all-day event's days as `yyyy-MM-dd`, both ends inclusive. All-day
 * events name UTC dates (`startsAt` is midnight UTC of the first day) and
 * Google's end date is exclusive: an event on Monday alone ends on Tuesday.
 * So the last day is the day before the end date. A zero-length or broken
 * event counts as its first day only.
 */
export function allDaySpan(ev: CalendarEvent): { firstDay: string; lastDay: string } {
  const firstDay = ev.startsAt.slice(0, 10);
  const endExclusive = ev.endsAt.slice(0, 10);
  if (endExclusive <= firstDay) return { firstDay, lastDay: firstDay };
  const end = new Date(`${endExclusive}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() - 1);
  return { firstDay, lastDay: end.toISOString().slice(0, 10) };
}

/** An all-day event placed in the week's all-day row. */
export interface AllDayBar {
  event: CalendarEvent;
  /** Columns 0–6 it covers in the visible week, both inclusive. */
  startCol: number;
  endCol: number;
  /** It started before the visible week or goes on after it (clamped at that edge). */
  continuesBefore: boolean;
  continuesAfter: boolean;
  /** Row within the all-day area: bars sharing a day never share a lane. */
  lane: number;
}

/**
 * The week's all-day events as bars across the days they cover, clamped
 * to the visible days, each in the first lane free across its whole span.
 * Earlier bars first, and of those the longer ones, so long events take
 * the top lanes as in Google Calendar.
 */
export function layoutAllDay(events: CalendarEvent[], days: Date[]): AllDayBar[] {
  const keys = days.map(dayKey);
  if (keys.length === 0) return [];
  const first = keys[0];
  const last = keys[keys.length - 1];

  const bars = events
    .filter((e) => e.isAllDay)
    .flatMap((event) => {
      const { firstDay, lastDay } = allDaySpan(event);
      if (lastDay < first || firstDay > last) return [];
      const from = firstDay < first ? first : firstDay;
      const to = lastDay > last ? last : lastDay;
      return [
        {
          event,
          startCol: keys.indexOf(from),
          endCol: keys.indexOf(to),
          continuesBefore: firstDay < first,
          continuesAfter: lastDay > last,
          lane: 0,
        },
      ];
    })
    .sort(
      (a, b) =>
        a.startCol - b.startCol ||
        b.endCol - a.endCol ||
        a.event.summary.localeCompare(b.event.summary),
    );

  // The last column used in each lane so far.
  const laneEnds: number[] = [];
  for (const bar of bars) {
    let lane = laneEnds.findIndex((end) => end < bar.startCol);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = bar.endCol;
    bar.lane = lane;
  }
  return bars;
}

/**
 * Where a timed event's piece on `day` sits in the event: a piece that
 * starts at midnight because the event began on an earlier day continues
 * from before; one cut at midnight continues after. An event ending exactly
 * at midnight ends on that day.
 */
export function timedSegment(
  ev: CalendarEvent,
  day: Date,
): { continuesBefore: boolean; continuesAfter: boolean; minutesBefore: number } {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(startOfDay(day), 1).getTime();
  const start = parseISO(ev.startsAt).getTime();
  const end = parseISO(ev.endsAt).getTime();
  return {
    continuesBefore: start < dayStart,
    continuesAfter: end > dayEnd,
    // How much of the event came before this day's piece.
    minutesBefore: Math.max(0, (dayStart - start) / 60_000),
  };
}

/** The mini calendar's grid: whole weeks (Mon–Sun) around `month`. */
export function monthGrid(month: Date): Date[] {
  return eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: WEEK_STARTS_ON }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: WEEK_STARTS_ON }),
  });
}
