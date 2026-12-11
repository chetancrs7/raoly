'use client';

import type { CreateTaskCommentInput, CreateTimeEntryInput } from '@pm/api-client';
import { type DBSchema, type IDBPDatabase, openDB } from 'idb';
import { useSyncExternalStore } from 'react';

/**
 * The offline write queue: actions taken without a connection, kept in
 * IndexedDB (they survive a reload or a closed tab) and replayed oldest
 * first when the connection is back (lib/offline-queue-processor.ts).
 *
 * Only three kinds, all safe to replay later: they add something or set a
 * state, and nothing on screen needs a server id from them.
 */
export type QueuedPayload =
  | { kind: 'log-time'; payload: CreateTimeEntryInput }
  | { kind: 'complete-task'; payload: { taskId: string } }
  | { kind: 'add-comment'; payload: { taskId: string; data: CreateTaskCommentInput } };

export type QueuedActionKind = QueuedPayload['kind'];

type Meta = {
  createdAt: number;
  attempts: number;
  lastAttempt: number | null;
  /** Why the last attempt failed: the "why is this stuck" answer. */
  lastError: string | null;
};

export type QueuedAction = QueuedPayload & Meta & { id: number };

/** After this many failed tries an action stops retrying by itself; "Sync now" still tries it. */
export const MAX_ATTEMPTS = 3;

const DB_NAME = 'raoly-offline';
const STORE = 'actions';

interface QueueDb extends DBSchema {
  actions: {
    key: number;
    value: QueuedPayload & Meta & { id?: number };
    indexes: { 'by-createdAt': number; 'by-kind': string };
  };
}

let dbPromise: Promise<IDBPDatabase<QueueDb>> | null = null;

function getDb(): Promise<IDBPDatabase<QueueDb>> {
  dbPromise ??= openDB<QueueDb>(DB_NAME, 1, {
    upgrade(db) {
      const store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      store.createIndex('by-createdAt', 'createdAt');
      store.createIndex('by-kind', 'kind');
    },
  });
  return dbPromise;
}

export async function enqueue(action: QueuedPayload): Promise<number> {
  const db = await getDb();
  const id = await db.add(STORE, {
    ...action,
    createdAt: Date.now(),
    attempts: 0,
    lastAttempt: null,
    lastError: null,
  });
  changed();
  return id;
}

/** Oldest first. */
export async function listAll(): Promise<QueuedAction[]> {
  const db = await getDb();
  return (await db.getAllFromIndex(STORE, 'by-createdAt')) as QueuedAction[];
}

export async function remove(id: number): Promise<void> {
  const db = await getDb();
  await db.delete(STORE, id);
  changed();
}

export async function markAttempt(id: number, error: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(STORE, 'readwrite');
  const item = await tx.store.get(id);
  if (item) {
    await tx.store.put({
      ...item,
      attempts: item.attempts + 1,
      lastAttempt: Date.now(),
      lastError: error,
    });
  }
  await tx.done;
  changed();
}

export async function clearAll(): Promise<void> {
  const db = await getDb();
  await db.clear(STORE);
  changed();
}

// ── What the banner shows ───────────────────────────────────────────────
// A small store over the queue: refreshed whenever this tab or another one
// changes it (BroadcastChannel), so there's nothing to poll.

export type QueueSnapshot = {
  /** Everything still in the queue. */
  pending: number;
  /** Of those, the ones that stopped retrying by themselves (MAX_ATTEMPTS). */
  stuck: number;
};

const EMPTY: QueueSnapshot = { pending: 0, stuck: 0 };
let snapshot = EMPTY;
const listeners = new Set<() => void>();
let channel: BroadcastChannel | null = null;

function changed(): void {
  channel?.postMessage('changed');
  void refresh();
}

async function refresh(): Promise<void> {
  try {
    const items = await listAll();
    const stuck = items.filter((i) => i.attempts >= MAX_ATTEMPTS).length;
    if (items.length === snapshot.pending && stuck === snapshot.stuck) return;
    snapshot = { pending: items.length, stuck };
  } catch {
    snapshot = EMPTY; // No IndexedDB here (some private windows): nothing can be queued.
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('raoly-offline-queue');
      channel.onmessage = () => void refresh();
    }
    void refresh();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      channel?.close();
      channel = null;
    }
  };
}

export function getQueueSnapshot(): QueueSnapshot {
  return snapshot;
}

export function useQueueSnapshot(): QueueSnapshot {
  return useSyncExternalStore(subscribe, getQueueSnapshot, () => EMPTY);
}
