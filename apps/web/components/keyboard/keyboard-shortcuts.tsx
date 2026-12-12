'use client';

import { getGetCurrentTimerQueryKey, type TimerStatus } from '@pm/api-client';
import { useQueryClient } from '@tanstack/react-query';

import { openAppDialog } from '@/lib/keyboard/app-dialogs';
import { useKeyboardShortcuts } from '@/lib/keyboard/use-keyboard-shortcuts';

/**
 * The (app) layout's keyboard shortcuts (lib/keyboard). The dialogs they
 * open, the `?` help included, are AppDialogs' (the palette's actions use the
 * same store), so there's one of each.
 */
export function KeyboardShortcuts() {
  const qc = useQueryClient();

  useKeyboardShortcuts({
    openDialog: openAppDialog,
    // The running-timer pill keeps this query fresh; read it at press time.
    timerRunning: () =>
      qc.getQueryData<TimerStatus>(getGetCurrentTimerQueryKey())?.running === true,
  });

  return null;
}
