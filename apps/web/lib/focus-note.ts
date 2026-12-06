'use client';

import { useSyncExternalStore } from 'react';

/**
 * The pomodoro that just ended on /focus, waiting for "What did you do?".
 * Set by whatever ended it (the watcher when time runs out, or Stop / Skip to
 * break); /focus shows the note dialog while it's set. In memory only: after a
 * reload the entry can still be edited in /time.
 */
export interface FocusNote {
  entryId: string;
  description: string | null;
  durationMinutes: number;
}

let current: FocusNote | null = null;
const listeners = new Set<() => void>();

export function askFocusNote(note: FocusNote | null): void {
  current = note;
  for (const l of listeners) l();
}

export function useFocusNote(): FocusNote | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => current,
    () => null,
  );
}
