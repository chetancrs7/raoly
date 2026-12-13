'use client';

import { useSyncExternalStore } from 'react';

import { captureFocus, returnFocusWhenSettled } from '@/lib/a11y/focus-return';

/**
 * The app-wide dialogs, one of them open at a time: opened by the command
 * palette's actions and by keyboard shortcuts alike, mounted once in the
 * (app) layout by AppDialogs, which loads each on its first open.
 */
export type AppDialog = 'task' | 'project' | 'time' | 'timer' | 'help';

let current: AppDialog | null = null;
// What had focus when the dialog opened (see returnFocus).
let opener: HTMLElement | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function openAppDialog(name: AppDialog): void {
  if (current === name) return;
  if (current === null) opener = captureFocus();
  current = name;
  for (const l of listeners) l();
}

/** Closes `name` if it's the one open (a late close never shuts the next dialog). */
export function closeAppDialog(name: AppDialog): void {
  if (current !== name) return;
  current = null;
  for (const l of listeners) l();
  returnFocus(opener);
  opener = null;
}

/**
 * Radix gives focus back to whatever had it when the dialog opened. After
 * a shortcut that's the page itself, and after a palette action it's the
 * palette's input, which is gone; either way focus ends up on <body> and
 * the next Tab starts from the top of the page. Once the dialog has
 * finished closing, if focus is lost: back to the opener if it's still
 * there, else the task row J/K had highlighted, else <main>.
 */
function returnFocus(el: HTMLElement | null) {
  returnFocusWhenSettled(
    () => document.querySelector('[role="dialog"], [role="alertdialog"]') === null,
    [el, '[data-task-id][data-active] a', '#main-content'],
  );
}

export function useAppDialog(): AppDialog | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}
