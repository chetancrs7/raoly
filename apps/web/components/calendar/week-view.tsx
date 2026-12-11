'use client';

import { useDraggable, useDroppable } from '@dnd-kit/core';
import type { CalendarEvent } from '@pm/shared';
import { addMinutes, format, isToday, parseISO, startOfDay } from 'date-fns';
import { CornerLeftDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { layoutDay, type PlacedEvent, timeLabel } from '@/lib/calendar';
import { timedSegment } from '@/lib/calendar-week-utils';
import { cn } from '@/lib/utils';

import { AllDayRow } from './all-day-row';
import { EventBlock } from './event-block';
import { EventResizeHandle } from './event-resize-handle';

/** Droppable ids for slots: `slot:<start ISO>`. */
export const SLOT_DROP_PREFIX = 'slot:';
/** Draggable ids for time blocks: `block:<event id>`, with the event as data. */
export const BLOCK_DRAG_PREFIX = 'block:';

/** Views.html: 44px per hour, 10 hours in view; the rest scrolls. */
export const HOUR_PX = 44;
const PX_PER_MINUTE = HOUR_PX / 60;
const VISIBLE_HOURS = 10;
const HOURS = Array.from({ length: 24 }, (_, h) => h);

/** What the week can do when it plans time blocks (inside WeekPlanner's DndContext). */
export interface WeekPlanning {
  /** Google allows creating events: blocks move and resize, empty slots take a click. */
  canEdit: boolean;
  onSlotClick: (start: Date) => void;
  /** Resolves when the change is saved (or failed), so the preview can go. */
  onResize: (event: CalendarEvent, minutes: number) => Promise<unknown>;
}

/**
 * Views.html week: a column per day with hour rows, Google events as blue
 * blocks (overlapping ones side by side), all-day events as bars across their
 * days in a row above, and a line at the current time. A timed event past
 * midnight is a block on each day it touches, cut at midnight. Opens scrolled to 08:00, or to now if later.
 * With `planning`: 30-minute drop targets for the tray, time blocks you can
 * drag to move and stretch by their bottom edge, and empty slots to click.
 */
export function WeekView({
  days,
  events,
  planning,
}: {
  days: Date[];
  events: CalendarEvent[];
  planning?: WeekPlanning;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const now = useNowMinute();

  useEffect(() => {
    const hour = Math.max(8, Math.min(new Date().getHours() - 1, 24 - VISIBLE_HOURS));
    scroller.current?.scrollTo({ top: hour * HOUR_PX });
  }, []);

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

        <AllDayRow days={days} events={events} />

        {/* Hours */}
        {/* Focusable so the hours can be scrolled from the keyboard too. */}
        <div
          ref={scroller}
          role="region"
          aria-label="Hours"
          tabIndex={0}
          className="overflow-y-auto rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ height: VISIBLE_HOURS * HOUR_PX }}
        >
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
                planning={planning}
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
  planning,
}: {
  day: Date;
  events: CalendarEvent[];
  now: Date;
  planning: WeekPlanning | undefined;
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
      {planning &&
        SLOTS.map((minutes) => {
          const start = new Date(day);
          start.setHours(0, minutes, 0, 0);
          return (
            <DropSlot
              key={minutes}
              start={start}
              top={(minutes / 60) * HOUR_PX}
              onClick={planning.canEdit ? planning.onSlotClick : undefined}
            />
          );
        })}
      {placed.map((p) => (
        <TimedEvent key={p.event.id} placed={p} day={day} planning={planning} />
      ))}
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

/**
 * A timed event placed in its day. Time blocks (with planning allowed) can
 * be dragged to move them and stretched by the bottom edge; other Google
 * events only open their details.
 */
function TimedEvent({
  placed: p,
  day,
  planning,
}: {
  placed: PlacedEvent;
  day: Date;
  planning: WeekPlanning | undefined;
}) {
  const editable = Boolean(planning?.canEdit && p.event.taskId);
  const segment = timedSegment(p.event, day);
  // A block past midnight moves by its first piece and stretches by its last.
  const movable = editable && !segment.continuesBefore;
  const resizable = editable && !segment.continuesAfter;
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    // One draggable per event: the other pieces get ids of their own and never drag.
    id: movable ? `${BLOCK_DRAG_PREFIX}${p.event.id}` : `piece:${p.event.id}:${day.toISOString()}`,
    data: { event: p.event },
    disabled: !movable,
  });
  const [preview, setPreview] = useState<number | null>(null);
  // Where the pointer went down, so a drag's trailing click doesn't open the popover.
  const pressedAt = useRef<{ x: number; y: number } | null>(null);

  const start = parseISO(p.event.startsAt);
  const duration = (parseISO(p.event.endsAt).getTime() - start.getTime()) / 60_000;
  // While stretching, the preview is the whole length; this piece shows what falls on its day.
  const shown = preview === null ? p.height : preview - segment.minutesBefore;
  const heightPx = Math.max(18, shown * PX_PER_MINUTE - 4);
  // Two lines (title, then time or place) need about 36px.
  const short = heightPx < 36;
  const detail =
    preview !== null
      ? `${format(start, 'HH:mm')}–${format(addMinutes(start, preview), 'HH:mm')}`
      : (p.event.location ?? timeLabel(p.event, day));

  return (
    <EventBlock
      event={p.event}
      triggerRef={movable ? setNodeRef : undefined}
      triggerProps={
        movable
          ? {
              ...attributes,
              ...listeners,
              onPointerDownCapture: (e) => {
                pressedAt.current = { x: e.clientX, y: e.clientY };
              },
              onClick: (e) => {
                const from = pressedAt.current;
                if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) {
                  e.preventDefault();
                }
              },
            }
          : undefined
      }
      className={cn(
        'absolute px-2',
        short ? 'py-0.5' : 'py-1.5',
        movable && 'cursor-grab touch-none active:cursor-grabbing',
        // Cut at midnight: square where it goes on, as in Google Calendar.
        segment.continuesBefore && 'rounded-t-[3px]',
        segment.continuesAfter && 'rounded-b-[3px]',
        isDragging && 'z-20 opacity-80 shadow-lg',
        preview !== null && 'z-10',
      )}
      style={{
        top: (p.top / 60) * HOUR_PX,
        height: heightPx,
        left: `calc(${String((p.lane / p.lanes) * 100)}% + 4px)`,
        width: `calc(${String(100 / p.lanes)}% - 8px)`,
        transform: transform
          ? `translate3d(${String(transform.x)}px, ${String(transform.y)}px, 0)`
          : undefined,
      }}
    >
      <div className="flex min-w-0 items-center gap-1 text-xs leading-tight font-medium">
        {segment.continuesBefore && (
          <CornerLeftDown
            aria-label="Continued from the day before"
            strokeWidth={1.8}
            className="size-3 shrink-0 text-ink-muted"
          />
        )}
        <span className="truncate">{p.event.summary}</span>
      </div>
      {!short && <div className="truncate text-[11px] text-ink-muted">{detail}</div>}
      {resizable && planning && !isDragging && (
        <EventResizeHandle
          durationMinutes={duration}
          pxPerMinute={PX_PER_MINUTE}
          onPreview={setPreview}
          onResize={(minutes) => {
            setPreview(minutes);
            void planning.onResize(p.event, minutes).finally(() => {
              setPreview(null);
            });
          }}
        />
      )}
    </EventBlock>
  );
}

/** Every 30 minutes of the day, in minutes from midnight. */
const SLOTS = Array.from({ length: 48 }, (_, i) => i * 30);

/**
 * A 30-minute slot: a drop target that lights up (the design's dashed green)
 * while a task or block is over it, and, when you can block time, a click
 * target that picks a task for it.
 */
function DropSlot({
  start,
  top,
  onClick,
}: {
  start: Date;
  top: number;
  onClick: ((start: Date) => void) | undefined;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${SLOT_DROP_PREFIX}${start.toISOString()}` });
  return (
    <div
      ref={setNodeRef}
      aria-hidden
      onClick={
        onClick
          ? () => {
              onClick(start);
            }
          : undefined
      }
      className={cn(
        'absolute right-1 left-1 rounded-[8px] border border-transparent',
        onClick && 'transition-colors duration-160 ease-raoly hover:bg-white/[0.03]',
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
