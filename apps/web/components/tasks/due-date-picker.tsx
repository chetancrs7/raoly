'use client';

import { format, parseISO } from 'date-fns';
import { CalendarDays, X } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { dueAtEndOfDay } from '@/lib/tasks';
import { cn } from '@/lib/utils';

/**
 * Pick a due day. The value is an ISO timestamp at the end of the picked day
 * (local time), so a task due today isn't overdue until midnight.
 */
export function DueDatePicker({
  id,
  value,
  onChange,
  clearable = true,
  compact = false,
}: {
  id?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  clearable?: boolean;
  /** The quick-add bar's small "Date" button. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const date = value ? parseISO(value) : undefined;

  return (
    <div className="flex items-center gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="secondary"
            size={compact ? 'sm' : 'default'}
            className={cn(
              'justify-start font-normal',
              !compact && 'w-full',
              !date && 'text-ink-muted',
            )}
          >
            <CalendarDays strokeWidth={1.6} aria-hidden />
            {date
              ? format(date, compact ? 'EEE, d MMM' : 'EEE, d MMM yyyy')
              : compact
                ? 'Date'
                : 'No due date'}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-1" align="start">
          <Calendar
            mode="single"
            selected={date}
            defaultMonth={date}
            onSelect={(day) => {
              onChange(day ? dueAtEndOfDay(day) : null);
              setOpen(false);
            }}
            autoFocus
          />
        </PopoverContent>
      </Popover>
      {clearable && value && (
        <Button
          type="button"
          variant="ghost"
          size={compact ? 'icon-sm' : 'icon'}
          aria-label="Clear due date"
          onClick={() => {
            onChange(null);
          }}
        >
          <X strokeWidth={1.6} aria-hidden />
        </Button>
      )}
    </div>
  );
}
