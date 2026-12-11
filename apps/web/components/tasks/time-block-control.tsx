'use client';

import type { Task } from '@pm/shared';
import { CalendarPlus, CalendarX } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { BlockTimeDialog } from '@/components/calendar/block-time-dialog';
import { blockLabel, useBlockAccess, useUnblockTime } from '@/components/calendar/use-time-blocks';
import { Button } from '@/components/ui/button';

/**
 * TaskDetail.html "Time block": when it is ("Fri 27 Nov, 10:00–12:00") with
 * Remove, or Block time. Without permission to create events, a link to
 * Integrations instead.
 */
export function TimeBlockControl({ task }: { task: Task }) {
  const access = useBlockAccess();
  const unblock = useUnblockTime();
  const [open, setOpen] = useState(false);

  if (task.googleCalendarEventId) {
    return (
      <>
        <span className="text-mint">
          {task.timeBlockStartsAt && task.timeBlockEndsAt
            ? blockLabel(task.timeBlockStartsAt, task.timeBlockEndsAt)
            : 'Scheduled'}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          disabled={unblock.pending}
          onClick={() => void unblock.run(task.id)}
        >
          <CalendarX strokeWidth={1.6} aria-hidden />
          {unblock.pending ? 'Removing…' : 'Remove'}
        </Button>
      </>
    );
  }
  if (access === 'not_connected' || access === 'needs_reconnect') {
    return (
      <span className="text-ink-faint">
        Not scheduled ·{' '}
        <Link
          href="/settings/integrations"
          className="text-ink-muted underline decoration-current/40 underline-offset-4 hover:decoration-current"
        >
          {access === 'not_connected' ? 'Connect Google' : 'Reconnect Google'}
        </Link>
      </span>
    );
  }
  return (
    <>
      <span className="text-ink-faint">Not scheduled</span>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-xs"
        disabled={access === 'loading'}
        onClick={() => {
          setOpen(true);
        }}
      >
        <CalendarPlus strokeWidth={1.6} aria-hidden /> Block time
      </Button>
      <BlockTimeDialog open={open} onOpenChange={setOpen} task={task} />
    </>
  );
}
