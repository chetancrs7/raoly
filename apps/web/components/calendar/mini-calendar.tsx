'use client';

import {
  addDays,
  addMonths,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { WEEK_STARTS_ON } from '@/lib/calendar';
import { monthGrid } from '@/lib/calendar-week-utils';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/**
 * A month beside the week: its own ‹ › change only the month it shows;
 * clicking a day jumps the week there (a day of the next or previous month
 * also turns the page). Today is a filled circle, the viewed week a band.
 * "Today" brings both back: this month here, this week there.
 */
export function MiniCalendar({
  weekStart,
  today,
  month,
  onMonthChange,
  onPickDay,
}: {
  /** First day (Monday) of the week the view shows. */
  weekStart: Date;
  today: Date;
  /** The month shown, from useMiniCalendarMonth (kept by the page, so it outlives loading). */
  month: Date;
  onMonthChange: (month: Date) => void;
  onPickDay: (day: Date) => void;
}) {
  const setMonth = (next: Date | ((m: Date) => Date)) => {
    onMonthChange(typeof next === 'function' ? next(month) : next);
  };
  const days = monthGrid(month);
  const viewed = (d: Date) =>
    isSameDay(startOfWeek(d, { weekStartsOn: WEEK_STARTS_ON }), weekStart);

  return (
    <nav aria-label="Pick a week" className="flex w-[212px] flex-col gap-1.5 text-xs">
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-7"
          aria-label="Previous month"
          onClick={() => {
            setMonth((m) => addMonths(m, -1));
          }}
        >
          <ChevronLeft strokeWidth={1.6} className="size-3.5" />
        </Button>
        <span aria-live="polite" className="text-[13px] font-medium text-ink">
          {format(month, 'MMMM yyyy')}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-7"
          aria-label="Next month"
          onClick={() => {
            setMonth((m) => addMonths(m, 1));
          }}
        >
          <ChevronRight strokeWidth={1.6} className="size-3.5" />
        </Button>
      </div>

      <div className="grid grid-cols-7 text-center text-[11px] text-ink-faint" aria-hidden>
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="py-0.5">
            {d}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-0.5">
        {days.map((day) => {
          const inMonth = isSameMonth(day, month);
          const isToday = isSameDay(day, today);
          const inWeek = viewed(day);
          const col = (day.getDay() + 6) % 7; // 0 = Monday
          return (
            <button
              key={day.toISOString()}
              type="button"
              aria-label={format(day, 'EEEE d MMMM yyyy')}
              aria-pressed={inWeek}
              aria-current={isToday ? 'date' : undefined}
              onClick={() => {
                if (!inMonth) setMonth(startOfMonth(day));
                onPickDay(day);
              }}
              className={cn(
                'group flex h-7 items-center justify-center outline-none',
                // The viewed week: one band, rounded at its ends.
                inWeek && 'bg-raised',
                inWeek && col === 0 && 'rounded-l-full',
                inWeek && col === 6 && 'rounded-r-full',
              )}
            >
              <span
                className={cn(
                  'flex size-6 items-center justify-center rounded-full tabular-nums',
                  'transition-colors duration-160 ease-raoly group-focus-visible:ring-2 group-focus-visible:ring-ring',
                  isToday
                    ? 'bg-ink font-semibold text-canvas'
                    : cn(
                        inMonth ? 'text-ink-soft' : 'text-ink-faint/60',
                        'group-hover:bg-white/[0.06]',
                      ),
                )}
              >
                {format(day, 'd')}
              </span>
            </button>
          );
        })}
      </div>

      <Button
        variant="ghost"
        size="sm"
        className="mt-0.5 h-8 w-full text-xs"
        onClick={() => {
          setMonth(startOfMonth(today));
          onPickDay(today);
        }}
      >
        Today
      </Button>
    </nav>
  );
}

/**
 * The month the mini calendar shows. Its own ‹ › and day picks set it; when
 * the week moves (the toolbar's ‹ Today ›) it turns the page only if it was
 * showing the old week and the new one has gone off its grid, so a month
 * you browsed to stays put.
 */
export function useMiniCalendarMonth(weekStart: Date): [Date, (month: Date) => void] {
  const [month, setMonth] = useState(() => startOfMonth(weekStart));
  const [shownWeek, setShownWeek] = useState(weekStart);
  if (shownWeek.getTime() !== weekStart.getTime()) {
    setShownWeek(weekStart);
    const grid = monthGrid(month);
    const has = (d: Date) => grid.some((g) => isSameDay(g, d));
    if (has(shownWeek) && !has(weekStart)) {
      // A week belongs to the month of its Thursday (as ISO weeks do).
      setMonth(startOfMonth(addDays(weekStart, 3)));
    }
  }
  return [month, setMonth];
}
