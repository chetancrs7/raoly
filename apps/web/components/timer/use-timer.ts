'use client';

import {
  type TimeEntry,
  type TimerStatus,
  type UpdateTimeEntryInput,
  useGetCurrentTimer,
  useStopTimer,
  useUpdateTimeEntry,
} from '@pm/api-client';
import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { getErrorMessage, isNotFound } from '@/lib/api-error';
import { formatDuration } from '@/lib/time-format';

import { clearDraft, readDraft } from './timer-draft';

/**
 * The running timer, shared by every component through the query cache (one
 * request however many read it). Polled every 15s and on window focus, so a
 * timer started or stopped elsewhere shows up.
 */
export function useCurrentTimer() {
  return useGetCurrentTimer({
    query: { refetchInterval: 15_000, refetchOnWindowFocus: true },
  });
}

/**
 * Seconds elapsed, ticking every second. Computed from the server's
 * `elapsedSeconds` plus the time since that response arrived, so the clock
 * never drifts and snaps to the server's value on every poll.
 */
export function useElapsed(status: TimerStatus | undefined, receivedAt: number): number {
  const base = status?.running ? status.elapsedSeconds : 0;
  const compute = useCallback(
    () => (status?.running ? base + Math.floor((Date.now() - receivedAt) / 1000) : 0),
    [status?.running, base, receivedAt],
  );
  const [elapsed, setElapsed] = useState(compute);

  useEffect(() => {
    setElapsed(compute());
    if (!status?.running) return;
    const id = setInterval(() => {
      setElapsed(compute());
    }, 1000);
    return () => {
      clearInterval(id);
    };
  }, [compute, status?.running]);

  return elapsed;
}

/**
 * Everything that changes when time does: entry lists, summaries, the timer,
 * and the audit log (every entry change writes an audit row).
 */
const isTimeQuery = (key: QueryKey) =>
  typeof key[0] === 'string' &&
  (key[0].startsWith('/time-entries') ||
    key[0].startsWith('/timers') ||
    key[0].startsWith('/audit-log'));

export function useInvalidateTime() {
  const qc = useQueryClient();
  return useCallback(
    () => qc.invalidateQueries({ predicate: (q) => isTimeQuery(q.queryKey) }),
    [qc],
  );
}

export interface StopOptions {
  /**
   * Cap the saved entry at this many minutes. A pomodoro noticed late (the
   * tab was closed when it ended) logs its planned length, not the overrun.
   */
  maxMinutes?: number;
  /** Replaces the "Timer stopped" toast; return null for no toast. */
  successToast?: (entry: TimeEntry) => string | null;
  /** No error toast when the timer was already stopped elsewhere. */
  quietIfGone?: boolean;
  /** End the entry here (ISO) instead of now, e.g. at the last activity. */
  endedAt?: string;
}

/**
 * Stop the timer, then apply the draft (description, billable) edited while
 * it ran, and any cap, to the saved entry. A failed stop leaves the timer
 * running. Resolves to the saved entry, or null if stopping failed.
 */
export function useStopRunningTimer() {
  const stop = useStopTimer();
  const update = useUpdateTimeEntry();
  const invalidate = useInvalidateTime();

  const run = useCallback(
    async (startedAt: string | null, options: StopOptions = {}): Promise<TimeEntry | null> => {
      try {
        let entry = await stop.mutateAsync({
          data: options.endedAt ? { endedAt: options.endedAt } : {},
        });
        const draft = startedAt ? readDraft(startedAt) : null;
        const description = draft?.description.trim() ?? '';
        const patch: UpdateTimeEntryInput = {};
        if (
          draft &&
          (description !== (entry.description ?? '') || draft.isBillable !== entry.isBillable)
        ) {
          patch.description = description || null;
          patch.isBillable = draft.isBillable;
        }
        if (options.maxMinutes !== undefined && entry.durationMinutes > options.maxMinutes) {
          patch.durationMinutes = options.maxMinutes;
        }
        if (Object.keys(patch).length > 0) {
          entry = await update.mutateAsync({ id: entry.id, data: patch });
        }
        clearDraft();
        const message = options.successToast
          ? options.successToast(entry)
          : `Timer stopped · ${formatDuration(entry.durationMinutes)} logged`;
        if (message) toast.success(message, { description: entry.description ?? undefined });
        return entry;
      } catch (err) {
        if (!(options.quietIfGone && isNotFound(err))) toast.error(getErrorMessage(err));
        return null;
      } finally {
        await invalidate();
      }
    },
    [stop, update, invalidate],
  );

  return { stop: run, pending: stop.isPending || update.isPending };
}
