'use client';

import { useCallback, useState } from 'react';

import { enqueue, type QueuedPayload } from './offline-queue';
import { isNetworkError } from './offline-queue-processor';
import { sendQueuedAction } from './offline-queue-sender';

/**
 * Sends the action, or queues it when the server can't be reached: offline
 * (the browser says so), or the request got no answer (TypeError). Resolves
 * `{ queued }`; an error response (4xx/5xx) still rejects, for the caller's
 * usual error handling: the server answered, so queuing wouldn't help.
 *
 * Plain fetches rather than TanStack mutations: those pause while the
 * browser is offline instead of failing, so nothing would ever be queued.
 */
export async function sendOrQueue(action: QueuedPayload): Promise<{ queued: boolean }> {
  if (!navigator.onLine) {
    await enqueue(action);
    return { queued: true };
  }
  try {
    await sendQueuedAction(action);
    return { queued: false };
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    await enqueue(action);
    return { queued: true };
  }
}

/** sendOrQueue with a pending flag, for forms. */
export function useOfflineMutation() {
  const [inFlight, setInFlight] = useState(0);
  const mutate = useCallback(async (action: QueuedPayload) => {
    setInFlight((n) => n + 1);
    try {
      return await sendOrQueue(action);
    } finally {
      setInFlight((n) => n - 1);
    }
  }, []);
  return { mutate, isPending: inFlight > 0 };
}

/** The toast for an action that was queued. */
export const QUEUED_DESCRIPTION = 'You’re offline: it syncs when you’re back.';
