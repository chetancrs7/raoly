'use client';

import { getGetCurrentTimerQueryKey, type TimerStatus } from '@pm/api-client';
import { useQueryClient } from '@tanstack/react-query';

import { closeAppDialog, openAppDialog, useAppDialog } from '@/lib/keyboard/app-dialogs';
import { useKeyboardShortcuts } from '@/lib/keyboard/use-keyboard-shortcuts';

import { KeyboardHelpDialog } from './keyboard-help-dialog';

/**
 * The (app) layout's keyboard shortcuts (lib/keyboard) and the `?` help.
 * The dialogs they open are the command palette's (same store), so there's
 * one of each.
 */
export function KeyboardShortcuts() {
  const qc = useQueryClient();
  const dialog = useAppDialog();

  useKeyboardShortcuts({
    openDialog: openAppDialog,
    // The running-timer pill keeps this query fresh; read it at press time.
    timerRunning: () =>
      qc.getQueryData<TimerStatus>(getGetCurrentTimerQueryKey())?.running === true,
  });

  return (
    <KeyboardHelpDialog
      open={dialog === 'help'}
      onOpenChange={(open) => {
        if (!open) closeAppDialog('help');
      }}
    />
  );
}
