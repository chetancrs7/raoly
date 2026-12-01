'use client';

import { useSyncExternalStore } from 'react';

/**
 * List vs kanban is a personal preference, not a filter, so it lives in
 * localStorage rather than the URL (links stay free of ?view=…). Every reader
 * subscribes to the same store, so the toggle and the view switch together,
 * and other tabs follow through the `storage` event.
 */
export type TasksView = 'list' | 'kanban';

const KEY = 'raoly:tasks-view';
const EVENT = 'raoly:tasks-view';

// Fallback when storage is blocked (private mode, disabled site data): the
// choice then lasts until the page reloads.
let memory: TasksView | null = null;

function read(): TasksView {
  try {
    return window.localStorage.getItem(KEY) === 'kanban' ? 'kanban' : 'list';
  } catch {
    return memory ?? 'list';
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

export function setTasksView(view: TasksView) {
  memory = view;
  try {
    window.localStorage.setItem(KEY, view);
  } catch {
    // Not persisted; `memory` keeps it for this page load.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** The server render (and first client render) is always "list". */
export function useTasksView(): TasksView {
  return useSyncExternalStore(subscribe, read, () => 'list');
}
