'use client';

import type { Project, Task } from '@pm/shared';
import { Loader2, RefreshCw } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';

import { useGoogleTasksAccess, useSyncAllNow, useSyncTaskNow } from './use-google-tasks';

/**
 * TaskDetail.html → Connections → Google Tasks: where this task is mirrored,
 * with "Sync now". Saves push on their own; this is for "now".
 */
export function TaskGoogleTasksStatus({ task, project }: { task: Task; project?: Project }) {
  const access = useGoogleTasksAccess();
  const sync = useSyncTaskNow();

  if (access === 'loading') return <span className="text-ink-faint">…</span>;
  if (access !== 'ready') {
    return (
      <span className="text-ink-faint">
        {access === 'not_connected' ? 'Not connected · ' : 'Tasks access not granted · '}
        <Link
          href="/settings/integrations"
          className="text-ink-muted underline decoration-current/40 underline-offset-4 hover:decoration-current"
        >
          Integrations
        </Link>
      </span>
    );
  }
  return (
    <>
      {task.googleTaskId ? (
        <span className="text-mint">Synced → “{project?.name ?? 'project'}” list</span>
      ) : (
        <span className="text-ink-muted">Not synced yet</span>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-xs"
        disabled={sync.pending}
        onClick={() => void sync.run(task.id)}
      >
        {sync.pending ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <RefreshCw strokeWidth={1.6} aria-hidden />
        )}
        {sync.pending ? 'Syncing…' : 'Sync now'}
      </Button>
    </>
  );
}

/** Project.html list header: "Synced with Google Tasks" once the list exists. */
export function ProjectGoogleTasksBadge({ project }: { project: Project }) {
  const access = useGoogleTasksAccess();
  if (access !== 'ready') return null;
  return project.googleTaskListId ? (
    <span className="inline-flex items-center gap-1.5 text-xs text-mint">
      <span aria-hidden className="size-2 rounded-full bg-mint" />
      Synced with Google Tasks
    </span>
  ) : (
    <span className="text-xs text-ink-faint">Syncs to Google Tasks on save</span>
  );
}

/** Integrations → Google Tasks card: push everything now. */
export function SyncAllTasksButton() {
  const sync = useSyncAllNow();
  return (
    <Button variant="secondary" size="sm" disabled={sync.pending} onClick={() => void sync.run()}>
      {sync.pending ? (
        <Loader2 className="animate-spin" aria-hidden />
      ) : (
        <RefreshCw strokeWidth={1.6} aria-hidden />
      )}
      {sync.pending ? 'Syncing…' : 'Sync all now'}
    </Button>
  );
}
