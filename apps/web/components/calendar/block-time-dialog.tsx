'use client';

import type { Task } from '@pm/shared';
import { addMinutes, format, isValid, parse } from 'date-fns';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

import { useBlockAccess, useBlockTime } from './use-time-blocks';

export const BLOCK_DURATIONS = [30, 60, 90, 120] as const;
const INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm";

const durationLabel = (m: number) =>
  m < 60
    ? `${String(m)}m`
    : m % 60
      ? `${String(Math.floor(m / 60))}h ${String(m % 60)}m`
      : `${String(m / 60)}h`;

/** The next full hour from now. */
function nextHour(): Date {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return d;
}

/**
 * Block time for a task: a start (prefilled from the slot it was dropped
 * on, else the next full hour) and a duration. Creates an event on the
 * primary Google Calendar.
 */
export function BlockTimeDialog({
  open,
  onOpenChange,
  task,
  defaultStart,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: Pick<Task, 'id' | 'title'>;
  defaultStart?: Date;
}) {
  const ids = { start: useId() };
  const access = useBlockAccess();
  const { run, pending } = useBlockTime();
  const [start, setStart] = useState('');
  const [duration, setDuration] = useState<number>(60);

  useEffect(() => {
    if (!open) return;
    setStart(format(defaultStart ?? nextHour(), INPUT_FORMAT));
    setDuration(60);
  }, [open, defaultStart]);

  // datetime-local gives local wall time with no zone: parse it as local.
  const startAt = start ? parse(start, INPUT_FORMAT, new Date()) : null;
  const valid = startAt !== null && isValid(startAt);

  async function submit() {
    if (!valid) return;
    if (await run(task.id, startAt, duration)) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Block time</DialogTitle>
          <DialogDescription className="line-clamp-2">{task.title}</DialogDescription>
        </DialogHeader>

        {access === 'not_connected' || access === 'needs_reconnect' ? (
          <p className="rounded-[12px] bg-raised px-4 py-3 text-[13px] text-ink-soft">
            {access === 'not_connected'
              ? 'Connect Google to block time on your calendar. '
              : 'Raoly can only read your calendar so far. Reconnect Google to allow time blocks. '}
            <Link href="/settings/integrations" className="text-ink underline underline-offset-4">
              Integrations
            </Link>
          </p>
        ) : (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
            className="flex flex-col gap-5"
          >
            <Field>
              <FieldLabel htmlFor={ids.start}>Start</FieldLabel>
              <Input
                id={ids.start}
                type="datetime-local"
                step={300}
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                }}
              />
            </Field>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Duration</legend>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Duration">
                {BLOCK_DURATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={duration === d}
                    onClick={() => {
                      setDuration(d);
                    }}
                    className={cn(
                      'h-9 rounded-full border px-4 text-[13px] transition-colors duration-160 ease-raoly outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      duration === d
                        ? 'border-mint bg-mint-tint text-mint'
                        : 'border-border-strong text-ink-soft hover:bg-raised',
                    )}
                  >
                    {durationLabel(d)}
                  </button>
                ))}
              </div>
              {valid && (
                <p className="text-xs text-ink-muted">
                  {format(startAt, 'EEE d MMM, HH:mm')}–
                  {format(addMinutes(startAt, duration), 'HH:mm')} · an event on your primary Google
                  Calendar
                </p>
              )}
            </fieldset>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!valid || pending}>
                {pending ? 'Blocking…' : 'Block time'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
