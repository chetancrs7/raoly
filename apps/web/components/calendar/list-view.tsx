'use client';

import type { CalendarEvent } from '@pm/shared';
import { format, isToday, isTomorrow } from 'date-fns';

import { eventsOn, timeLabel } from '@/lib/calendar';

import { EventBlock } from './event-block';

/**
 * Every event of the month, day by day ("Today", "Tomorrow", "Thu 3 Dec"),
 * all-day ones first. Days without events are left out.
 */
export function ListView({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const withEvents = days
    .map((day) => ({ day, list: eventsOn(events, day) }))
    .filter((d) => d.list.length > 0);

  if (withEvents.length === 0) {
    return (
      <p className="rounded-[14px] border border-dashed border-border-strong py-12 text-center text-[13px] text-ink-muted">
        No events in this range.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {withEvents.map(({ day, list }) => (
        <section key={day.toISOString()} className="flex flex-col gap-2">
          <h3 className="text-xs text-ink-faint">
            {isToday(day) ? 'Today' : isTomorrow(day) ? 'Tomorrow' : format(day, 'EEE d MMM')}
          </h3>
          <ul className="flex flex-col gap-1.5">
            {list.map((e) => (
              <li key={e.id} className="flex items-stretch gap-3">
                <span className="w-24 shrink-0 pt-2.5 text-xs text-ink-muted tabular-nums">
                  {timeLabel(e, day)}
                </span>
                <EventBlock event={e} className="min-w-0 flex-1 px-3 py-2">
                  <div className="truncate text-sm">{e.summary}</div>
                  {e.location && (
                    <div className="truncate text-xs text-ink-muted">{e.location}</div>
                  )}
                </EventBlock>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
