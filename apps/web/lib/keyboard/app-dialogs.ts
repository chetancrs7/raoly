'use client';

import { useSyncExternalStore } from 'react';

/**
 * The app-wide dialogs, one of them open at a time: opened by the command
 * palette's actions and by keyboard shortcuts alike, mounted once (by the
 * palette and the shortcuts component in the (app) layout).
 */
export type AppDialog = 'task' | 'project' | 'time' | 'timer' | 'help';

let current: AppDialog | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function openAppDialog(name: AppDialog): void {
  if (current === name) return;
  current = name;
  for (const l of listeners) l();
}

/** Closes `name` if it's the one open (a late close never shuts the next dialog). */
export function closeAppDialog(name: AppDialog): void {
  if (current !== name) return;
  current = null;
  for (const l of listeners) l();
}

export function useAppDialog(): AppDialog | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}
