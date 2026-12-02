'use client';

import { useGetCalendarSyncStatus, useGetGoogleStatus, useSyncCalendar } from '@pm/api-client';
import { GOOGLE_SCOPES } from '@pm/shared';
import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';

import { getErrorMessage } from '@/lib/api-error';

export type CalendarAccess = 'loading' | 'not_connected' | 'not_granted' | 'ready';

/** Whether Google is connected with Calendar access. */
export function useCalendarAccess(): CalendarAccess {
  const status = useGetGoogleStatus();
  if (!status.data) return 'loading';
  if (!status.data.connected) return 'not_connected';
  return status.data.scopes.includes(GOOGLE_SCOPES.calendar) ? 'ready' : 'not_granted';
}

const isCalendarQuery = (key: QueryKey) =>
  typeof key[0] === 'string' && key[0].startsWith('/calendar');

/**
 * "Sync now": refresh the mirror from Google, then every calendar query.
 * `quiet` skips the success toast (the automatic first sync).
 */
export function useCalendarSyncNow() {
  const qc = useQueryClient();
  const sync = useSyncCalendar();
  const run = useCallback(
    async ({ quiet = false }: { quiet?: boolean } = {}) => {
      try {
        const r = await sync.mutateAsync({ data: {} });
        if (!quiet) {
          toast.success('Calendar synced', {
            description: `${String(r.upserted)} events · ${String(r.deleted)} removed`,
          });
        }
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        await qc.invalidateQueries({ predicate: (q) => isCalendarQuery(q.queryKey) });
      }
    },
    [sync, qc],
  );
  return { run, pending: sync.isPending };
}

/**
 * The mirror's status, and a first sync if there has never been one (just
 * connected): otherwise the calendar would sit empty until the 15-minute job.
 */
export function useCalendarStatus(access: CalendarAccess) {
  const status = useGetCalendarSyncStatus({ query: { enabled: access === 'ready' } });
  const { run, pending } = useCalendarSyncNow();
  const started = useRef(false);
  useEffect(() => {
    if (access !== 'ready' || !status.data || status.data.lastSyncedAt || started.current) return;
    started.current = true;
    void run({ quiet: true });
  }, [access, status.data, run]);
  return { status, firstSync: pending && !status.data?.lastSyncedAt };
}
