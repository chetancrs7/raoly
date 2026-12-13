'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';

import { type AppDialog, closeAppDialog, useAppDialog } from '@/lib/keyboard/app-dialogs';

// Each one's form code (react-hook-form, the date picker, …) is fetched the
// first time that dialog opens.
const TaskDialog = dynamic(
  () => import('@/components/tasks/task-dialog').then((m) => ({ default: m.TaskDialog })),
  { ssr: false },
);
const TimeEntryDialog = dynamic(
  () => import('@/components/time/time-entry-dialog').then((m) => ({ default: m.TimeEntryDialog })),
  { ssr: false },
);
const TimerStartDialog = dynamic(
  () =>
    import('@/components/timer/timer-start-dialog').then((m) => ({ default: m.TimerStartDialog })),
  { ssr: false },
);
const CreateProjectDialog = dynamic(
  () =>
    import('@/components/projects/create-project-dialog').then((m) => ({
      default: m.CreateProjectDialog,
    })),
  { ssr: false },
);

const KeyboardHelpDialog = dynamic(
  () =>
    import('@/components/keyboard/keyboard-help-dialog').then((m) => ({
      default: m.KeyboardHelpDialog,
    })),
  { ssr: false },
);

/**
 * The app-wide dialogs that the palette's actions, the project panel and the
 * N, L, T, ⇧N and ? shortcuts open (lib/keyboard/app-dialogs.ts), mounted
 * once in the (app) layout. Each mounts the first time it's asked for and
 * then stays, so later opens are instant and closing still animates.
 */
export function AppDialogs() {
  const dialog = useAppDialog();
  const [loaded, setLoaded] = useState<ReadonlySet<AppDialog>>(() => new Set());

  if (dialog && !loaded.has(dialog)) {
    setLoaded(new Set(loaded).add(dialog));
  }
  const onOpenChange = (name: AppDialog) => (open: boolean) => {
    if (!open) closeAppDialog(name);
  };

  return (
    <>
      {loaded.has('task') && (
        <TaskDialog open={dialog === 'task'} onOpenChange={onOpenChange('task')} />
      )}
      {loaded.has('time') && (
        <TimeEntryDialog open={dialog === 'time'} onOpenChange={onOpenChange('time')} />
      )}
      {loaded.has('timer') && (
        <TimerStartDialog open={dialog === 'timer'} onOpenChange={onOpenChange('timer')} />
      )}
      {loaded.has('project') && (
        <CreateProjectDialog open={dialog === 'project'} onOpenChange={onOpenChange('project')} />
      )}
      {loaded.has('help') && (
        <KeyboardHelpDialog open={dialog === 'help'} onOpenChange={onOpenChange('help')} />
      )}
    </>
  );
}
