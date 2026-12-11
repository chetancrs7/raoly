'use client';

import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw, WifiOff } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useSyncExternalStore } from 'react';
import { toast } from 'sonner';

import { DUR_BASE, EASE_OUT } from '@/components/motion/stagger';
import { Button } from '@/components/ui/button';
import { clearAll, useQueueSnapshot } from '@/lib/offline-queue';
import { getSyncing, setupOfflineSync, subscribeSyncing, syncQueue } from '@/lib/offline-sync';

function subscribeOnline(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

function actions(n: number): string {
  return `${String(n)} ${n === 1 ? 'action' : 'actions'}`;
}

/**
 * The offline pill at the top of the page (Mobile.html): shown while
 * offline, or while queued actions wait to sync; gone otherwise. Also wires
 * the queue's replay into the signed-in app (lib/offline-sync.ts).
 */
export function OfflineBanner() {
  const qc = useQueryClient();
  useEffect(() => setupOfflineSync(qc), [qc]);

  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const syncing = useSyncExternalStore(subscribeSyncing, getSyncing, () => false);
  const { pending, stuck } = useQueueSnapshot();

  if (online && pending === 0) return null;

  let message: string;
  if (!online) {
    message =
      pending > 0
        ? `Offline · ${actions(pending)} queued, will sync`
        : 'Offline · showing what’s already loaded';
  } else if (syncing) {
    message = `Syncing ${actions(pending)}…`;
  } else if (stuck > 0) {
    message = `${actions(stuck)} couldn’t sync`;
  } else {
    message = `${actions(pending)} queued, will sync`;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DUR_BASE, ease: EASE_OUT }}
      className="mb-5 flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 rounded-control bg-sky-tint py-1.5 pr-1.5 pl-3 text-xs text-sky"
    >
      <span role="status" className="flex flex-1 items-center gap-2">
        {online ? (
          <RefreshCw
            className={syncing ? 'size-3.5 motion-safe:animate-spin' : 'size-3.5'}
            strokeWidth={1.8}
            aria-hidden
          />
        ) : (
          <WifiOff className="size-3.5" strokeWidth={1.8} aria-hidden />
        )}
        {message}
      </span>
      {pending > 0 && (
        <span className="flex items-center gap-1">
          {online && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2.5 text-xs text-sky hover:bg-sky/10 hover:text-sky"
              disabled={syncing}
              onClick={() => void syncQueue(qc, { manual: true })}
            >
              Sync now
            </Button>
          )}
          {/* No confirmation: it's the way out when something won't sync. */}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2.5 text-xs text-sky hover:bg-sky/10 hover:text-sky"
            onClick={() => {
              void clearAll().then(() => toast.success('Offline queue cleared'));
            }}
          >
            Clear
          </Button>
        </span>
      )}
    </motion.div>
  );
}
