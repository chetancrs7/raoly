'use client';

import { ApiClientError } from '@pm/api-client';

import { listAll, markAttempt, MAX_ATTEMPTS, type QueuedActionKind, remove } from './offline-queue';
import { sendQueuedAction } from './offline-queue-sender';

/** Retries wait 2s, 4s, … after a failure (exponential), unless synced by hand. */
const BASE_BACKOFF_MS = 2_000;

export type SyncResult = {
  synced: number;
  /** Refused by the server for good (4xx): removed from the queue. */
  dropped: { kind: QueuedActionKind; message: string }[];
  /** Failed for now (5xx, no connection): kept, to retry. */
  failed: number;
  /** Of `failed`, the ones that just used their last automatic try. */
  gaveUp: number;
};

const NOTHING: SyncResult = { synced: 0, dropped: [], failed: 0, gaveUp: 0 };

/** fetch rejects with a TypeError when the request never got an answer. */
export function isNetworkError(err: unknown): boolean {
  return err instanceof TypeError;
}

/**
 * A 4xx won't change on a retry (the task was deleted, the input is
 * invalid), so the action is dropped. Except 401 (signing in again fixes
 * it), 408 and 429 (try later), which are kept like a 5xx.
 */
function isPermanent(err: unknown): err is ApiClientError {
  return (
    err instanceof ApiClientError &&
    err.status >= 400 &&
    err.status < 500 &&
    ![401, 408, 429].includes(err.status)
  );
}

let running = false;

/**
 * Replays the queue, oldest first. Called when the connection comes back,
 * when the app opens, every few seconds while something is waiting, and by
 * "Sync now" (`manual`: also retries actions that gave up, ignoring the
 * backoff).
 *
 * One sync at a time across every open tab (a Web Lock; a flag where
 * there's none), or two tabs would send the same action twice.
 */
export async function processQueue({ manual = false } = {}): Promise<SyncResult> {
  if (!navigator.onLine) return NOTHING;
  if ('locks' in navigator) {
    return navigator.locks.request('raoly-offline-sync', { ifAvailable: true }, (lock) =>
      lock ? run(manual) : NOTHING,
    );
  }
  if (running) return NOTHING;
  running = true;
  try {
    return await run(manual);
  } finally {
    running = false;
  }
}

async function run(manual: boolean): Promise<SyncResult> {
  const result: SyncResult = { synced: 0, dropped: [], failed: 0, gaveUp: 0 };
  const now = Date.now();

  for (const item of await listAll()) {
    if (!manual) {
      if (item.attempts >= MAX_ATTEMPTS) continue;
      const wait = BASE_BACKOFF_MS * 2 ** Math.max(0, item.attempts - 1);
      if (item.lastAttempt !== null && now < item.lastAttempt + wait) continue;
    }
    try {
      await sendQueuedAction(item);
      await remove(item.id);
      result.synced++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (isPermanent(err)) {
        await remove(item.id);
        result.dropped.push({ kind: item.kind, message });
        continue;
      }
      await markAttempt(
        item.id,
        err instanceof ApiClientError ? `HTTP ${String(err.status)}: ${message}` : message,
      );
      result.failed++;
      if (item.attempts + 1 === MAX_ATTEMPTS) result.gaveUp++;
      // The connection dropped again: the rest would fail the same way.
      if (isNetworkError(err)) break;
    }
  }
  return result;
}
