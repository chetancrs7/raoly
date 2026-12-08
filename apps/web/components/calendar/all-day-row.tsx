'use client';

import type { CalendarEvent } from '@pm/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';

import { layoutAllDay } from '@/lib/calendar-week-utils';
import { cn } from '@/lib/utils';

import { EventBlock } from './event-block';

/** One lane of bars. */
const LANE_PX = 24;

/**
 * The week's all-day events as bars across the days they cover (Mon–Wed is
 * one bar over three columns), stacked in lanes where they share a day.
 * Events running past the week are cut at its edge, with a square end and a
 * chevron. Each bar opens the same details as a timed event.
 */
export function AllDayRow({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const bars = useMemo(() => layoutAllDay(events, days), [events, days]);
  if (bars.length === 0) return null;
  const lanes = Math.max(...bars.map((b) => b.lane)) + 1;

  return (
    <div className="flex border-b border-divider">
      <div className="w-12 shrink-0 py-1.5 text-[11px] text-ink-faint">All day</div>
      <div className="relative min-w-0 flex-1">
        {/* The day columns' dividers, behind the bars. */}
        <div aria-hidden className="absolute inset-0 grid grid-cols-7">
          {days.map((d) => (
            <div key={d.toISOString()} className="border-l border-divider" />
          ))}
        </div>
        <ul
          aria-label="All-day events"
          className="relative grid grid-cols-7 gap-y-1 py-1"
          style={{ gridTemplateRows: `repeat(${String(lanes)}, ${String(LANE_PX)}px)` }}
        >
          {bars.map((b) => (
            <li
              key={b.event.id}
              className="min-w-0 px-1"
              style={{
                gridColumn: `${String(b.startCol + 1)} / ${String(b.endCol + 2)}`,
                gridRow: b.lane + 1,
              }}
            >
              <EventBlock
                event={b.event}
                className={cn(
                  'h-full w-full flex-row items-center gap-1 px-2',
                  b.continuesBefore && 'rounded-l-[3px]',
                  b.continuesAfter && 'rounded-r-[3px]',
                )}
              >
                {b.continuesBefore && (
                  <ChevronLeft
                    aria-label="Started before this week"
                    strokeWidth={1.8}
                    className="size-3 shrink-0 text-ink-muted"
                  />
                )}
                <span className="min-w-0 flex-1 truncate text-xs font-medium">
                  {b.event.summary}
                </span>
                {b.continuesAfter && (
                  <ChevronRight
                    aria-label="Goes on after this week"
                    strokeWidth={1.8}
                    className="size-3 shrink-0 text-ink-muted"
                  />
                )}
              </EventBlock>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
