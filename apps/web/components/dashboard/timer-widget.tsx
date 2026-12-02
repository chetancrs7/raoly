'use client';

import { useListProjects } from '@pm/api-client';
import { Play, Square, Timer } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { TimerStartDialog } from '@/components/timer/timer-start-dialog';
import { useCurrentTimer, useElapsed, useStopRunningTimer } from '@/components/timer/use-timer';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import { formatClock } from '@/lib/time-format';

const SIZE = 168;
const RADIUS = 74;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Main.html timer card: a ring with the live clock, then the project, the
 * description and Stop timer / Focus mode. Idle, it offers Start timer (a
 * dialog with the /time card's fields). The ring fills once an hour, like a
 * minute hand.
 */
export function TimerWidget() {
  const timer = useCurrentTimer();
  const elapsed = useElapsed(timer.data, timer.dataUpdatedAt);
  const projects = useListProjects({ pageSize: 100 });
  const { stop, pending } = useStopRunningTimer();
  const [startOpen, setStartOpen] = useState(false);

  const shell =
    'flex flex-[2_1_460px] flex-wrap items-center gap-7 rounded-card border border-border bg-surface p-5';

  if (timer.isPending) {
    return (
      <section aria-busy aria-label="Timer" className={shell}>
        <Skeleton className="size-[168px] rounded-full" />
        <div className="flex flex-[1_1_240px] flex-col gap-3">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-11 w-56" />
        </div>
      </section>
    );
  }
  if (timer.isError && !timer.data) {
    return (
      <section aria-label="Timer" className={shell}>
        <div role="alert" className="flex flex-1 flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-[13px] text-ink-muted">
            Couldn’t reach the timer. {getErrorMessage(timer.error)}
          </p>
          <Button
            variant="secondary"
            size="sm"
            disabled={timer.isRefetching}
            onClick={() => void timer.refetch()}
          >
            {timer.isRefetching ? 'Retrying…' : 'Retry'}
          </Button>
        </div>
      </section>
    );
  }

  const status = timer.data;
  const running = status.running;
  const project = projects.data?.items.find((p) => p.id === status.projectId);
  const fraction = running ? (elapsed % 3600) / 3600 : 0;

  return (
    <section aria-labelledby="dashboard-timer" className={shell}>
      <div className="relative size-[168px] shrink-0">
        <svg
          viewBox={`0 0 ${String(SIZE)} ${String(SIZE)}`}
          className="size-full -rotate-90"
          aria-hidden
        >
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            className="fill-none stroke-[#262626]"
            strokeWidth={10}
          />
          {running && (
            <circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              className="fill-none stroke-mint transition-[stroke-dashoffset] duration-1000 ease-linear"
              strokeWidth={10}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            role="timer"
            aria-label="Elapsed time"
            className="font-display text-[30px] font-light tabular-nums"
          >
            {formatClock(running ? elapsed : 0)}
          </span>
          <span className="text-xs text-ink-muted">
            {running ? (status.mode === 'pomodoro' ? 'pomodoro' : 'running') : 'idle'}
          </span>
        </div>
      </div>

      <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-2.5">
        <h2 id="dashboard-timer" className="font-display text-lg font-medium">
          Timer
        </h2>
        {running ? (
          <>
            <div className="truncate font-display text-[22px] font-medium">
              {project?.name ?? '…'}
            </div>
            <p className="line-clamp-2 text-[13px] text-ink-muted">
              {status.description ?? 'No description'}
            </p>
          </>
        ) : (
          <>
            <div className="font-display text-[22px] font-medium">No timer running</div>
            <p className="text-[13px] text-ink-muted">Start tracking to see your day build up.</p>
          </>
        )}
        <div className="mt-1.5 flex flex-wrap gap-2">
          {running ? (
            <Button disabled={pending} onClick={() => void stop(status.startedAt)}>
              <Square className="size-3.5 fill-current" aria-hidden />
              {pending ? 'Stopping…' : 'Stop timer'}
            </Button>
          ) : (
            <Button
              onClick={() => {
                setStartOpen(true);
              }}
            >
              <Play className="size-4 fill-current" aria-hidden /> Start timer
            </Button>
          )}
          <Button variant="secondary" asChild>
            <Link href="/focus">
              <Timer strokeWidth={1.6} aria-hidden /> Focus mode
            </Link>
          </Button>
        </div>
      </div>
      <TimerStartDialog open={startOpen} onOpenChange={setStartOpen} />
    </section>
  );
}
