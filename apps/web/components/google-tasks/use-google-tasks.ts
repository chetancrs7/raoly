'use client';

import {
  getListProjectsQueryKey,
  useGetGoogleStatus,
  useSyncAllTasksToGoogle,
  useSyncTaskToGoogle,
} from '@pm/api-client';
import { GOOGLE_SCOPES } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { useInvalidateTasks } from '@/components/tasks/use-task-mutations';
import { getErrorMessage } from '@/lib/api-error';

export type GoogleTasksAccess = 'loading' | 'not_connected' | 'not_granted' | 'ready';

/** Whether saves are being pushed to Google Tasks for this user. */
export function useGoogleTasksAccess(): GoogleTasksAccess {
  const status = useGetGoogleStatus();
  if (!status.data) return 'loading';
  if (!status.data.connected) return 'not_connected';
  return status.data.scopes.includes(GOOGLE_SCOPES.tasks) ? 'ready' : 'not_granted';
}

/** After a push: tasks (googleTaskId) and projects (googleTaskListId) changed. */
function useRefreshAfterSync() {
  const qc = useQueryClient();
  const invalidateTasks = useInvalidateTasks();
  return () =>
    Promise.all([invalidateTasks(), qc.invalidateQueries({ queryKey: getListProjectsQueryKey() })]);
}

/** "Sync now" for one task, with a toast either way. */
export function useSyncTaskNow() {
  const sync = useSyncTaskToGoogle();
  const refresh = useRefreshAfterSync();
  return {
    pending: sync.isPending,
    run: async (taskId: string) => {
      try {
        const r = await sync.mutateAsync({ id: taskId });
        toast.success(r.action === 'created' ? 'Added to Google Tasks' : 'Updated in Google Tasks');
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        await refresh();
      }
    },
  };
}

/** "Sync all": every task, one list per project. Partial failures are a warning. */
export function useSyncAllNow() {
  const sync = useSyncAllTasksToGoogle();
  const refresh = useRefreshAfterSync();
  return {
    pending: sync.isPending,
    run: async () => {
      try {
        const r = await sync.mutateAsync();
        const summary = `${String(r.created)} added, ${String(r.updated)} updated`;
        if (r.failed > 0) {
          toast.warning(`Google Tasks: ${summary}, ${String(r.failed)} failed`, {
            description: r.errors[0]?.message,
          });
        } else {
          toast.success(`Google Tasks is up to date`, { description: summary });
        }
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        await refresh();
      }
    },
  };
}
