'use client';

import { useListProjects } from '@pm/api-client';
import { Square } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { ProjectDot } from '@/components/projects/project-dot';
import { formatClock } from '@/lib/time-format';

import { useCurrentTimer, useElapsed, useStopRunningTimer } from './use-timer';

/** Pages that show the timer in a card of their own. */
const PAGES_WITH_TIMER = new Set(['/', '/time']);

/**
 * A running timer stays visible on every page: a floating pill with the live
 * clock, the project and Stop. Hidden on /time and the dashboard, which have
 * their own timer card. It slides in and out with Motion (a fade only with
 * reduced motion).
 */
export function RunningTimerPill() {
  const pathname = usePathname();
  const timer = useCurrentTimer();
  const elapsed = useElapsed(timer.data, timer.dataUpdatedAt);
  const projects = useListProjects(
    { pageSize: 100 },
    { query: { enabled: timer.data?.running === true } },
  );
  const { stop, pending } = useStopRunningTimer();

  const status = timer.data;
  const visible = status?.running === true && !PAGES_WITH_TIMER.has(pathname);
  const project = projects.data?.items.find((p) => p.id === status?.projectId);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-label="Timer running"
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={{ type: 'spring', duration: 0.24, bounce: 0.15 }}
          className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full border border-border-strong bg-raised py-2 pr-2 pl-4 shadow-2xl"
        >
          <span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-mint" />
          <Link
            href={status.mode === 'pomodoro' ? '/focus' : '/time'}
            aria-label={status.mode === 'pomodoro' ? 'Open focus mode' : 'Open time tracking'}
            className="flex min-w-0 items-center gap-3 rounded-full outline-none hover:text-ink-soft focus-visible:ring-2 focus-visible:ring-ring"
          >
            {status.mode === 'pomodoro' && (
              <span className="rounded-full bg-mint-tint px-2 py-0.5 text-[11px] font-medium text-mint">
                Pomodoro
              </span>
            )}
            <span className="font-display text-lg font-light tabular-nums">
              {formatClock(elapsed)}
            </span>
            <span className="hidden min-w-0 items-center gap-2 text-[13px] text-ink-muted sm:flex">
              <ProjectDot color={project?.color ?? null} />
              <span className="max-w-48 truncate">
                {status.description
                  ? `${project?.name ?? ''} · ${status.description}`
                  : project?.name}
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => void stop(status.startedAt)}
            disabled={pending}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-coral px-4 font-display text-sm font-semibold text-canvas transition-colors duration-160 ease-raoly hover:bg-coral/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
          >
            <Square className="size-3.5 fill-current" aria-hidden />
            {pending ? 'Stopping…' : 'Stop'}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
