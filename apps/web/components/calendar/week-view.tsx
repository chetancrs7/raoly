'use client';

import { useDroppable } from '@dnd-kit/core';
import type { CalendarEvent } from '@pm/shared';
import { format, isToday, startOfDay } from 'date-fns';
import { useEffect, useRef, useState } from 'react';

import { eventsOn, layoutDay, timeLabel } from '@/lib/calendar';
import { cn } from '@/lib/utils';

import { EventBlock } from './event-block';

/** Droppable ids for slots: `slot:<start ISO>`. */
export const SLOT_DROP_PREFIX = 'slot:';

/** Views.html: 44px per hour, 10 hours in view; the rest scrolls. */
const HOUR_PX = 44;
const VISIBLE_HOURS = 10;
const HOURS = Array.from({ length: 24 }, (_, h) => h);

/**
 * Views.html week: a column per day with hour rows, Google events as blue
 * blocks (overlapping ones side by side), all-day events in a row above, and
 * a line at the current time. Opens scrolled to 08:00, or to now if later.
 */
export function WeekView({
  days,
  events,
  droppable = false,
}: {
  days: Date[];
  events: CalendarEvent[];
  /** 30-minute drop targets for tasks dragged from the tray (inside a DndContext). */
  droppable?: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const now = useNowMinute();

  useEffect(() => {
    const hour = Math.max(8, Math.min(new Date().getHours() - 1, 24 - VISIBLE_HOURS));
    scroller.current?.scrollTo({ top: hour * HOUR_PX });
  }, []);

  const allDay = days.map((d) => eventsOn(events, d).filter((e) => e.isAllDay));
  const hasAllDay = allDay.some((list) => list.length > 0);

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[820px]">
        {/* Day headers */}
        <div className="flex">
          <div className="w-12 shrink-0" />
          {days.map((d) => (
            <div
              key={d.toISOString()}
              className="flex h-8 flex-1 items-center justify-center border-l border-divider"
            >
              <span
                className={cn(
                  'rounded-full px-3 py-0.5 text-xs',
                  isToday(d) ? 'bg-ink font-medium text-canvas' : 'text-ink-muted',
                )}
              >
                {format(d, 'EEE d')}
              </span>
            </div>
          ))}
        </div>

        {/* All-day row */}
        {hasAllDay && (
          <div className="flex border-b border-divider">
            <div className="w-12 shrink-0 py-1.5 text-[11px] text-ink-faint">All day</div>
            {allDay.map((list, i) => (
              <div
                key={i}
                className="flex min-w-0 flex-1 flex-col gap-1 border-l border-divider p-1"
              >
                {list.map((e) => (
                  <EventBlock key={e.id} event={e} className="px-2 py-1">
                    <div className="truncate text-xs font-medium">{e.summary}</div>
                  </EventBlock>
                ))}
              </div>
            ))}
          </div>
        )}

        {/* Hours */}
        <div ref={scroller} className="overflow-y-auto" style={{ height: VISIBLE_HOURS * HOUR_PX }}>
          <div className="flex">
            <div className="w-12 shrink-0">
              {HOURS.map((h) => (
                <div key={h} className="text-[11px] text-ink-faint" style={{ height: HOUR_PX }}>
                  {String(h).padStart(2, '0')}:00
                </div>
              ))}
            </div>
            {days.map((d) => (
              <DayColumn
                key={d.toISOString()}
                day={d}
                events={events}
                now={now}
                droppable={droppable}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function DayColumn({
  day,
  events,
  now,
  droppable,
}: {
  day: Date;
  events: CalendarEvent[];
  now: Date;
  droppable: boolean;
}) {
  const placed = layoutDay(events, day);
  const nowMinutes = (now.getTime() - startOfDay(day).getTime()) / 60_000;
  const showNow = isToday(day) && nowMinutes >= 0 && nowMinutes < 24 * 60;

  return (
    <div
      className="relative flex-1 border-l border-divider"
      style={{
        height: 24 * HOUR_PX,
        backgroundImage: 'linear-gradient(#1F1F1F 1px, transparent 1px)',
        backgroundSize: `100% ${String(HOUR_PX)}px`,
      }}
    >
      {droppable &&
        SLOTS.map((minutes) => {
          const start = new Date(day);
          start.setHours(0, minutes, 0, 0);
          return <DropSlot key={minutes} start={start} top={(minutes / 60) * HOUR_PX} />;
        })}
      {placed.map((p) => {
        const heightPx = Math.max(18, (p.height / 60) * HOUR_PX - 4);
        // Two lines (title, then time or place) need about 36px.
        const short = heightPx < 36;
        return (
          <EventBlock
            key={p.event.id}
            event={p.event}
            className={cn('absolute px-2', short ? 'py-0.5' : 'py-1.5')}
            style={{
              top: (p.top / 60) * HOUR_PX,
              height: heightPx,
              left: `calc(${String((p.lane / p.lanes) * 100)}% + 4px)`,
              width: `calc(${String(100 / p.lanes)}% - 8px)`,
            }}
          >
            <div className="truncate text-xs leading-tight font-medium">{p.event.summary}</div>
            {!short && (
              <div className="truncate text-[11px] text-ink-muted">
                {p.event.location ?? timeLabel(p.event, day)}
              </div>
            )}
          </EventBlock>
        );
      })}
      {showNow && (
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 left-0 h-0.5 bg-coral"
          style={{ top: (nowMinutes / 60) * HOUR_PX }}
        >
          <span className="absolute -top-[3px] -left-1 size-2 rounded-full bg-coral" />
        </div>
      )}
    </div>
  );
}

/** Every 30 minutes of the day, in minutes from midnight. */
const SLOTS = Array.from({ length: 48 }, (_, i) => i * 30);

/** A 30-minute drop target; lights up (the design's dashed green) while a task is over it. */
function DropSlot({ start, top }: { start: Date; top: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `${SLOT_DROP_PREFIX}${start.toISOString()}` });
  return (
    <div
      ref={setNodeRef}
      aria-hidden
      className={cn(
        'absolute right-1 left-1 rounded-[8px] border border-transparent',
        isOver && 'border-dashed border-[#4F8A63] bg-[#1F3327]',
      )}
      style={{ top, height: HOUR_PX / 2 }}
    />
  );
}

/** The current time, refreshed every minute (for the now line). */
function useNowMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => {
      clearInterval(id);
    };
  }, []);
  return now;
}
