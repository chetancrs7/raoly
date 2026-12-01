'use client';

import { Coffee, Square, Timer } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatClock, formatDuration, formatTime } from '@/lib/time-format';
import { cn } from '@/lib/utils';

import { useCurrentTimer, useElapsed, useStopRunningTimer } from './use-timer';

export type IdleChoice = 'keep' | 'stop-at-last' | 'stop-now';

/**
 * "Still working?" A decision, not a notification: Escape, clicks outside
 * and the close button are all off, so the time logged is always an explicit
 * choice. Each option says what it will log.
 */
export function IdlePrompt({
  open,
  lastActivityAt,
  onResolve,
}: {
  open: boolean;
  /** Already clamped to the timer's start. */
  lastActivityAt: Date;
  onResolve: (choice: IdleChoice) => void;
}) {
  const timer = useCurrentTimer();
  const elapsed = useElapsed(timer.data, timer.dataUpdatedAt);
  const { stop, pending } = useStopRunningTimer();

  const status = timer.data;
  const startedAt = status?.running ? status.startedAt : null;
  const lastIso = lastActivityAt.toISOString();
  const last = formatTime(lastIso);
  // Time between the start and the last activity: what option 2 logs.
  const activeMinutes = startedAt
    ? Math.floor((lastActivityAt.getTime() - new Date(startedAt).getTime()) / 60_000)
    : 0;
  const canStopAtLast =
    startedAt !== null && lastActivityAt.getTime() > new Date(startedAt).getTime();

  async function stopAt(choice: 'stop-at-last' | 'stop-now') {
    const entry = await stop(startedAt, {
      endedAt: choice === 'stop-at-last' ? lastIso : undefined,
      successToast: (e) =>
        choice === 'stop-at-last'
          ? `Stopped at ${last} · ${formatDuration(e.durationMinutes)} logged`
          : `Timer stopped · ${formatDuration(e.durationMinutes)} logged`,
    });
    // Stopped, or already gone (stopped elsewhere): either way, done here.
    if (entry || !status?.running) onResolve(choice);
  }

  return (
    <Dialog open={open}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-md"
        onEscapeKeyDown={(e) => {
          e.preventDefault();
        }}
        onInteractOutside={(e) => {
          e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>Still working?</DialogTitle>
          <DialogDescription>
            Your timer has been running for{' '}
            <span className="font-medium text-ink tabular-nums">{formatClock(elapsed)}</span>, but
            there’s been no activity since <span className="font-medium text-ink">{last}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Choice
            icon={<Timer className="size-5" aria-hidden />}
            title="Still working — keep it running"
            detail="Logs the full time when you stop"
            primary
            disabled={pending}
            onClick={() => {
              onResolve('keep');
            }}
          />
          <Choice
            icon={<Coffee className="size-5" aria-hidden />}
            title={`I stepped away at ${last}`}
            detail={
              canStopAtLast
                ? `Stops at ${last} · logs ${formatDuration(Math.max(1, activeMinutes))}`
                : 'No activity since it started'
            }
            disabled={pending || !canStopAtLast}
            onClick={() => void stopAt('stop-at-last')}
          />
          <Choice
            icon={<Square className="size-4 fill-current" aria-hidden />}
            title="Stop now"
            detail="Logs up to this moment"
            disabled={pending}
            onClick={() => void stopAt('stop-now')}
          />
        </div>

        <p className="text-xs text-ink-faint">
          Change or turn off idle detection in{' '}
          <Link href="/settings" className="underline underline-offset-2 hover:text-ink">
            Settings
          </Link>
          .
        </p>
      </DialogContent>
    </Dialog>
  );
}

function Choice({
  icon,
  title,
  detail,
  primary,
  disabled,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-control border px-4 py-3 text-left transition-colors duration-160 ease-raoly outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        primary
          ? 'border-ink bg-ink text-canvas enabled:hover:bg-ink/90'
          : 'border-border-strong bg-raised text-ink enabled:hover:bg-inner-card',
      )}
    >
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className={cn('block text-xs', primary ? 'text-canvas/70' : 'text-ink-muted')}>
          {detail}
        </span>
      </span>
    </button>
  );
}
