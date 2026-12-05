'use client';

import { useSyncExternalStore } from 'react';

/**
 * How tightly the /tasks list is packed. A per-device comfort setting (like
 * list vs board), so it lives in localStorage, not on the account: compact on
 * a laptop and roomy on a big screen is a reasonable mix. Every reader
 * subscribes to one store, and other tabs follow through `storage`.
 */
export const TASKS_DENSITIES = ['compact', 'comfortable', 'spacious'] as const;
export type TasksDensity = (typeof TASKS_DENSITIES)[number];

const KEY = 'raoly:tasks-density';
const EVENT = 'raoly:tasks-density';
const DEFAULT: TasksDensity = 'comfortable';

// Fallback when storage is blocked: the choice lasts until the page reloads.
let memory: TasksDensity | null = null;

const isDensity = (v: unknown): v is TasksDensity => TASKS_DENSITIES.includes(v as TasksDensity);

function read(): TasksDensity {
  try {
    const v = window.localStorage.getItem(KEY);
    return isDensity(v) ? v : DEFAULT;
  } catch {
    return memory ?? DEFAULT;
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) onChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(EVENT, onChange);
  };
}

export function setTasksDensity(density: TasksDensity) {
  memory = density;
  try {
    window.localStorage.setItem(KEY, density);
  } catch {
    // Not persisted; `memory` keeps it for this page load.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** The server render (and first client render) is always "comfortable". */
export function useTasksDensity(): TasksDensity {
  return useSyncExternalStore(subscribe, read, () => DEFAULT);
}
