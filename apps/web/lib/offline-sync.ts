'use client';

import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { announce } from './a11y/announce';
import { clearAll, getQueueSnapshot } from './offline-queue';
import { processQueue, type SyncResult } from './offline-queue-processor';

const RETRY_EVERY_MS = 10_000;
/** How long reconnecting waits for the queue before reads resume anyway. */
const FLUSH_BEFORE_REFETCH_MS = 5_000;

const LABEL = {
  'log-time': 'Logged time',
  'complete-task': 'A completed task',
  'add-comment': 'A comment',
} as const;

function plural(n: number, word: string): string {
  return `${String(n)} ${word}${n === 1 ? '' : 's'}`;
}

// ── Syncing flag, for the banner ────────────────────────────────────────
let syncing = false;
const syncingListeners = new Set<() => void>();
function setSyncing(value: boolean) {
  syncing = value;
  for (const l of syncingListeners) l();
}
export function subscribeSyncing(listener: () => void): () => void {
  syncingListeners.add(listener);
  return () => syncingListeners.delete(listener);
}
export function getSyncing(): boolean {
  return syncing;
}

/** Replays the queue and says what happened (quietly when nothing did). */
export async function syncQueue(qc: QueryClient, { manual = false } = {}): Promise<void> {
  if (getQueueSnapshot().pending === 0 && !manual) return;
  setSyncing(true);
  let result: SyncResult;
  try {
    result = await processQueue({ manual });
  } finally {
    setSyncing(false);
  }

  if (result.synced > 0) {
    toast.success(`Synced ${plural(result.synced, 'offline action')}`);
    await qc.invalidateQueries();
  }
  // Failures also go to the assertive region: they need attention now,
  // and a polite toast waits its turn.
  if (result.dropped.length > 0) {
    const first = result.dropped[0];
    announce(`${plural(result.dropped.length, 'offline action')} couldn’t sync`, 'assertive');
    toast.error(`${plural(result.dropped.length, 'offline action')} couldn’t sync`, {
      description:
        result.dropped.length === 1
          ? `${LABEL[first.kind]} was refused: ${first.message}`
          : 'The server refused them, so they were removed.',
    });
  }
  if (result.gaveUp > 0) {
    announce(`${plural(result.gaveUp, 'offline action')} still won’t sync`, 'assertive');
    toast.error(`${plural(result.gaveUp, 'offline action')} still won’t sync`, {
      description: 'Tried 3 times. Use Sync now in the banner to try again, or Clear.',
    });
  } else if (manual && result.failed > 0 && result.synced === 0) {
    toast.error('Couldn’t reach the server', { description: 'Your actions are still queued.' });
  }
}

/**
 * Wires the queue into the signed-in app. Returns the cleanup.
 *
 * - Reconnecting replays the queue *before* TanStack Query is told it's
 *   online, so its refetch-on-reconnect reads the synced data instead of
 *   briefly undoing what was done offline (a completed task reappearing).
 * - The queue is also replayed when the app opens and, while something is
 *   waiting, every 10s (the processor's backoff decides what's due).
 */
export function setupOfflineSync(qc: QueryClient): () => void {
  onlineManager.setEventListener((setOnline) => {
    const onOnline = () => {
      void Promise.race([
        syncQueue(qc),
        new Promise((resolve) => setTimeout(resolve, FLUSH_BEFORE_REFETCH_MS)),
      ]).finally(() => {
        setOnline(true);
      });
    };
    const onOffline = () => {
      setOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  });

  void syncQueue(qc);
  const timer = setInterval(() => {
    void syncQueue(qc);
  }, RETRY_EVERY_MS);

  return () => {
    clearInterval(timer);
    // Back to TanStack's own behaviour (the same events, no replay).
    onlineManager.setEventListener((setOnline) => {
      const on = () => {
        setOnline(true);
      };
      const off = () => {
        setOnline(false);
      };
      window.addEventListener('online', on);
      window.addEventListener('offline', off);
      return () => {
        window.removeEventListener('online', on);
        window.removeEventListener('offline', off);
      };
    });
  };
}

/**
 * On sign-out: queued actions and cached pages belong to the user who
 * leaves, so they go too (the next person must not replay or see them).
 */
export async function clearOfflineData(): Promise<void> {
  await clearAll().catch(() => undefined);
  // Not in every browser (or private window).
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.controller?.postMessage({ type: 'clear-pages' });
}
