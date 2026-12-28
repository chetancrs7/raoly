'use client';

import { useListProjects, useStartTimer } from '@pm/api-client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { rememberedProject, rememberProject } from '@/components/tasks/last-project';
import { getErrorMessage } from '@/lib/api-error';

import { writeDraft } from './timer-draft';
import { useInvalidateTime } from './use-timer';

/**
 * State and submit for starting a timer: project (the last one used, if it
 * still exists), optional task, description and billable flag. Shared by the
 * /time idle card and the dashboard's start dialog.
 *
 * Resolves `start()` to true once a timer runs (a new one, or one that was
 * already running elsewhere), false if starting failed.
 */
export function useStartTimerForm() {
  const projects = useListProjects({ pageSize: 100 });
  const startTimer = useStartTimer();
  const invalidate = useInvalidateTime();
  const [projectId, setProjectIdState] = useState('');
  const [taskId, setTaskId] = useState('');
  const [description, setDescription] = useState('');
  const [isBillable, setIsBillable] = useState(true);

  const items = projects.data?.items ?? [];
  useEffect(() => {
    if (projectId || items.length === 0) return;
    const remembered = rememberedProject();
    setProjectIdState(
      items.some((p) => p.id === remembered) ? (remembered ?? '') : (items[0]?.id ?? ''),
    );
  }, [items, projectId]);

  /** A task belongs to one project, so changing the project clears it. */
  const setProjectId = (id: string) => {
    setProjectIdState(id);
    setTaskId('');
  };

  async function start(): Promise<boolean> {
    if (!projectId) {
      toast.error('Pick a project first');
      return false;
    }
    try {
      const { status, alreadyRunning } = await startTimer.mutateAsync({
        data: {
          projectId,
          taskId: taskId || undefined,
          description: description.trim() || undefined,
        },
      });
      if (alreadyRunning) {
        toast.info('A timer was already running, so showing that one');
      } else if (status.startedAt) {
        writeDraft({ startedAt: status.startedAt, description: description.trim(), isBillable });
        rememberProject(projectId);
        setDescription('');
        setTaskId('');
      }
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err));
      return false;
    } finally {
      await invalidate();
    }
  }

  return {
    projects: items,
    projectsPending: projects.isPending,
    projectId,
    setProjectId,
    taskId,
    setTaskId,
    description,
    setDescription,
    isBillable,
    setIsBillable,
    start,
    pending: startTimer.isPending,
  };
}
