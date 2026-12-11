'use client';

import {
  getGetTaskQueryKey,
  getListTasksQueryKey,
  useReopenTask,
  useReorderTasks,
  useUpdateTask,
} from '@pm/api-client';
import type { Task, TaskList, TaskStatus } from '@pm/shared';
import { type QueryClient, type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { toast } from 'sonner';

import { announce } from '@/lib/a11y/announce';
import { getErrorMessage } from '@/lib/api-error';
import { QUEUED_DESCRIPTION, sendOrQueue } from '@/lib/use-offline-mutation';

/** Every task query: lists (`/tasks`), the tree (`/tasks/tree`) and single tasks (`/tasks/:id`). */
const isTaskQuery = (key: QueryKey) => typeof key[0] === 'string' && key[0].startsWith('/tasks');

/**
 * Refetch every task query after a mutation. Lists are filtered, sorted and
 * paginated, so the server's answer replaces any optimistic guess.
 */
export function useInvalidateTasks() {
  const qc = useQueryClient();
  return useCallback(
    () => qc.invalidateQueries({ predicate: (q) => isTaskQuery(q.queryKey) }),
    [qc],
  );
}

/**
 * Apply `patch` to the task wherever it is cached (every list page and its
 * own query) and return a function that puts the previous data back.
 */
async function patchTaskEverywhere(qc: QueryClient, id: string, patch: Partial<Task>) {
  const listKey = getListTasksQueryKey()[0];
  const taskKey = getGetTaskQueryKey(id);
  // Don't let an in-flight refetch overwrite the optimistic state.
  await qc.cancelQueries({ predicate: (q) => isTaskQuery(q.queryKey) });

  const lists = qc.getQueriesData<TaskList>({ queryKey: [listKey] });
  const single = qc.getQueryData<Task>(taskKey);

  for (const [key, data] of lists) {
    if (!data) continue;
    qc.setQueryData<TaskList>(key, {
      ...data,
      items: data.items.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    });
  }
  if (single) qc.setQueryData<Task>(taskKey, { ...single, ...patch });

  return () => {
    for (const [key, data] of lists) qc.setQueryData(key, data);
    if (single) qc.setQueryData(taskKey, single);
  };
}

/**
 * Complete / reopen with an optimistic update: the checkbox and strikethrough
 * change at once, the request runs behind it, and a failure restores the
 * cache and shows the error. Completing offers Undo.
 */
export function useToggleTaskDone() {
  const qc = useQueryClient();
  const reopen = useReopenTask();
  const invalidate = useInvalidateTasks();

  const run = useCallback(
    async (task: Task, done: boolean, { silent = false }: { silent?: boolean } = {}) => {
      const rollback = await patchTaskEverywhere(qc, task.id, {
        status: done ? 'done' : 'todo',
        completedAt: done ? new Date().toISOString() : null,
      });
      // Completing works offline too: queued, and the optimistic tick stays.
      // Reopening needs the connection.
      let queued = false;
      try {
        if (done) {
          ({ queued } = await sendOrQueue({ kind: 'complete-task', payload: { taskId: task.id } }));
        } else {
          await reopen.mutateAsync({ id: task.id });
        }
        if (silent) {
          // No toast (the Undo action): screen readers still hear it.
          announce(done ? `Task completed: ${task.title}` : `Task reopened: ${task.title}`);
        } else if (queued) {
          toast.success('Task completed', { description: QUEUED_DESCRIPTION });
        } else if (done) {
          toast.success('Task completed', {
            description: task.title,
            action: {
              label: 'Undo',
              onClick: () => void run(task, false, { silent: true }),
            },
          });
        } else {
          toast.success('Task reopened', { description: task.title });
        }
      } catch (err) {
        rollback();
        toast.error(getErrorMessage(err));
      } finally {
        // Queued: reads are paused until the connection is back (a refetch
        // would never settle), and the sync refetches everything then.
        if (!queued) await invalidate();
      }
    },
    [qc, reopen, invalidate],
  );

  return run;
}

/** Kanban move: PATCH status optimistically; the API keeps completedAt in step. */
export function useMoveTask() {
  const qc = useQueryClient();
  const update = useUpdateTask();
  const invalidate = useInvalidateTasks();

  return useCallback(
    async (task: Task, status: TaskStatus) => {
      const rollback = await patchTaskEverywhere(qc, task.id, { status });
      try {
        await update.mutateAsync({ id: task.id, data: { status } });
      } catch (err) {
        rollback();
        toast.error(`Couldn’t move “${task.title}”`, { description: getErrorMessage(err) });
      } finally {
        await invalidate();
      }
    },
    [qc, update, invalidate],
  );
}

/**
 * A board column of one project, top to bottom, after a drag: the cached
 * lists show the new order (and the moved task's new status) at once, the
 * server stores it, a failure puts things back. Tasks hidden by filters keep
 * their place on the server.
 */
export function useReorderColumn() {
  const qc = useQueryClient();
  const reorder = useReorderTasks();
  const invalidate = useInvalidateTasks();

  return useCallback(
    async (projectId: string, status: TaskStatus, orderedIds: string[], moved: Task) => {
      const listKey = getListTasksQueryKey()[0];
      await qc.cancelQueries({ predicate: (q) => isTaskQuery(q.queryKey) });
      const lists = qc.getQueriesData<TaskList>({ queryKey: [listKey] });
      const rank = new Map(orderedIds.map((id, i) => [id, i]));
      for (const [key, data] of lists) {
        if (!data) continue;
        const inColumn = data.items
          .filter((t) => rank.has(t.id))
          .map((t) => ({ ...t, status, position: (rank.get(t.id) ?? 0) + 1 }))
          .sort((a, b) => a.position - b.position);
        const rest = data.items.filter((t) => !rank.has(t.id));
        // Put the column back where its first task was, in its new order.
        const at = data.items.findIndex((t) => rank.has(t.id) && t.status === status);
        const insertAt =
          at === -1 ? rest.length : data.items.slice(0, at).filter((t) => !rank.has(t.id)).length;
        qc.setQueryData<TaskList>(key, {
          ...data,
          items: [...rest.slice(0, insertAt), ...inColumn, ...rest.slice(insertAt)],
        });
      }
      try {
        await reorder.mutateAsync({ data: { projectId, status, orderedIds } });
      } catch (err) {
        for (const [key, data] of lists) qc.setQueryData(key, data);
        toast.error(`Couldn’t move “${moved.title}”`, { description: getErrorMessage(err) });
      } finally {
        await invalidate();
      }
    },
    [qc, reorder, invalidate],
  );
}
