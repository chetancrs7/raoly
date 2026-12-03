'use client';

import {
  useBlockTaskTime,
  useGetGoogleStatus,
  useUnblockTaskTime,
  useUpdateTaskBlockTime,
} from '@pm/api-client';
import { GOOGLE_SCOPES } from '@pm/shared';
import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { useCallback } from 'react';
import { toast } from 'sonner';

import { getErrorMessage } from '@/lib/api-error';

export type BlockAccess = 'loading' | 'not_connected' | 'needs_reconnect' | 'ready';

/**
 * Whether Raoly may create events. Connections made before time blocks only
 * granted calendar.readonly; those need a reconnect.
 */
export function useBlockAccess(): BlockAccess {
  const status = useGetGoogleStatus();
  if (!status.data) return 'loading';
  if (!status.data.connected) return 'not_connected';
  return status.data.scopes.includes(GOOGLE_SCOPES.calendarEvents) ? 'ready' : 'needs_reconnect';
}

/** Tasks (the block fields) and the calendar (the event) both change. */
const isAffected = (key: QueryKey) =>
  typeof key[0] === 'string' && (key[0].startsWith('/tasks') || key[0].startsWith('/calendar'));

function useRefresh() {
  const qc = useQueryClient();
  return useCallback(
    () => qc.invalidateQueries({ predicate: (q) => isAffected(q.queryKey) }),
    [qc],
  );
}

/** "Fri 27 Nov, 10:00–12:00". */
export function blockLabel(startIso: string, endIso: string): string {
  const start = parseISO(startIso);
  const end = parseISO(endIso);
  const sameDay = format(start, 'yyyy-MM-dd') === format(end, 'yyyy-MM-dd');
  return sameDay
    ? `${format(start, 'EEE d MMM, HH:mm')}–${format(end, 'HH:mm')}`
    : `${format(start, 'EEE d MMM, HH:mm')} – ${format(end, 'EEE d MMM, HH:mm')}`;
}

/** Create a block; resolves to true on success. Toasts either way. */
export function useBlockTime() {
  const block = useBlockTaskTime();
  const refresh = useRefresh();
  const run = useCallback(
    async (taskId: string, startAt: Date, durationMinutes: number): Promise<boolean> => {
      try {
        const r = await block.mutateAsync({
          id: taskId,
          data: { startAt: startAt.toISOString(), durationMinutes },
        });
        toast.success('Time blocked', { description: blockLabel(r.startAt, r.endAt) });
        return true;
      } catch (err) {
        toast.error(getErrorMessage(err));
        return false;
      } finally {
        await refresh();
      }
    },
    [block, refresh],
  );
  return { run, pending: block.isPending };
}

/**
 * Move and/or resize a task's block (PATCH the Google event); resolves to
 * true on success. Toasts "Block moved" or "Block resized", or the error.
 */
export function useMoveBlock() {
  const update = useUpdateTaskBlockTime();
  const refresh = useRefresh();
  const run = useCallback(
    async (
      taskId: string,
      startAt: Date,
      durationMinutes: number,
      kind: 'moved' | 'resized',
    ): Promise<boolean> => {
      try {
        const r = await update.mutateAsync({
          id: taskId,
          data: { startAt: startAt.toISOString(), durationMinutes },
        });
        toast.success(kind === 'moved' ? 'Block moved' : 'Block resized', {
          description: blockLabel(r.startAt, r.endAt),
        });
        return true;
      } catch (err) {
        toast.error(getErrorMessage(err));
        return false;
      } finally {
        await refresh();
      }
    },
    [update, refresh],
  );
  return { run, pending: update.isPending };
}

/** Remove a task's block (deletes the Google event). */
export function useUnblockTime() {
  const unblock = useUnblockTaskTime();
  const refresh = useRefresh();
  const run = useCallback(
    async (taskId: string) => {
      try {
        await unblock.mutateAsync({ id: taskId });
        toast.success('Time block removed');
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        await refresh();
      }
    },
    [unblock, refresh],
  );
  return { run, pending: unblock.isPending };
}
