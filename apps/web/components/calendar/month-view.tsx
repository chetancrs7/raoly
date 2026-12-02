'use client';

import type { CalendarEvent } from '@pm/shared';
import { format, isSameDay, isSameMonth, isToday, parseISO } from 'date-fns';
import Link from 'next/link';

import { dayKey, eventsOn } from '@/lib/calendar';
import { cn } from '@/lib/utils';

import { EventBlock } from './event-block';

const SHOWN = 3;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * The month grid: whole weeks around the month, up to three events a day
 * ("09:30 Stand-up"; all-day ones lighter), then "+N more", which opens
 * that day's week.
 */
export function MonthView({
  days,
  month,
  events,
}: {
  days: Date[];
  month: Date;
  events: CalendarEvent[];
}) {
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[700px] overflow-hidden rounded-[14px] border border-divider">
        <div className="grid grid-cols-7 border-b border-divider bg-raised">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-1.5 text-center text-xs text-ink-muted">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d, i) => {
            const list = eventsOn(events, d);
            const more = list.length - SHOWN;
            return (
              <div
                key={d.toISOString()}
                className={cn(
                  'flex min-h-[110px] min-w-0 flex-col gap-1 border-divider p-1.5',
                  i % 7 !== 6 && 'border-r',
                  i < days.length - 7 && 'border-b',
                  !isSameMonth(d, month) && 'bg-[#121212] text-ink-faint',
                )}
              >
                <span
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full text-xs',
                    isToday(d) && 'bg-ink font-medium text-canvas',
                  )}
                >
                  {format(d, 'd')}
                </span>
                {list.slice(0, SHOWN).map((e) => (
                  <EventBlock
                    key={e.id}
                    event={e}
                    className={cn('px-1.5 py-0.5', e.isAllDay && 'border-sky/40 bg-sky-tint')}
                  >
                    <span className="block truncate text-[11px]">
                      {!e.isAllDay && isSameDay(parseISO(e.startsAt), d) && (
                        <span className="mr-1 text-ink-muted tabular-nums">
                          {format(parseISO(e.startsAt), 'HH:mm')}
                        </span>
                      )}
                      {e.summary}
                    </span>
                  </EventBlock>
                ))}
                {more > 0 && (
                  <Link
                    href={`/calendar?view=week&date=${dayKey(d)}`}
                    scroll={false}
                    className="text-[11px] text-ink-muted hover:text-ink"
                  >
                    +{more} more
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
