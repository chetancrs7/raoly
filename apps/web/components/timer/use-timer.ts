'use client';

import {
  type TimerStatus,
  useGetCurrentTimer,
  useStopTimer,
  useUpdateTimeEntry,
} from '@pm/api-client';
import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { getErrorMessage } from '@/lib/api-error';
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

/** Everything that shows time: entry lists, summaries, the timer. */
const isTimeQuery = (key: QueryKey) =>
  typeof key[0] === 'string' &&
  (key[0].startsWith('/time-entries') || key[0].startsWith('/timers'));

export function useInvalidateTime() {
  const qc = useQueryClient();
  return useCallback(
    () => qc.invalidateQueries({ predicate: (q) => isTimeQuery(q.queryKey) }),
    [qc],
  );
}

/**
 * Stop the timer, then apply the draft (description, billable) edited while
 * it ran to the saved entry. A failed stop leaves the timer running.
 */
export function useStopRunningTimer() {
  const stop = useStopTimer();
  const update = useUpdateTimeEntry();
  const invalidate = useInvalidateTime();

  const run = useCallback(
    async (startedAt: string | null) => {
      try {
        let entry = await stop.mutateAsync();
        const draft = startedAt ? readDraft(startedAt) : null;
        const description = draft?.description.trim() ?? '';
        if (
          draft &&
          (description !== (entry.description ?? '') || draft.isBillable !== entry.isBillable)
        ) {
          entry = await update.mutateAsync({
            id: entry.id,
            data: { description: description || null, isBillable: draft.isBillable },
          });
        }
        clearDraft();
        toast.success(`Timer stopped · ${formatDuration(entry.durationMinutes)} logged`, {
          description: entry.description ?? undefined,
        });
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        await invalidate();
      }
    },
    [stop, update, invalidate],
  );

  return { stop: run, pending: stop.isPending || update.isPending };
}
