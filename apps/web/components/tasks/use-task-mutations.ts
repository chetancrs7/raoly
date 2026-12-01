'use client';

import {
  getGetTaskQueryKey,
  getListTasksQueryKey,
  useCompleteTask,
  useReopenTask,
  useUpdateTask,
} from '@pm/api-client';
import type { Task, TaskList, TaskStatus } from '@pm/shared';
import { type QueryClient, type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { toast } from 'sonner';

import { getErrorMessage } from '@/lib/api-error';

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
  const complete = useCompleteTask();
  const reopen = useReopenTask();
  const invalidate = useInvalidateTasks();

  const run = useCallback(
    async (task: Task, done: boolean, { silent = false }: { silent?: boolean } = {}) => {
      const rollback = await patchTaskEverywhere(qc, task.id, {
        status: done ? 'done' : 'todo',
        completedAt: done ? new Date().toISOString() : null,
      });
      try {
        await (done ? complete : reopen).mutateAsync({ id: task.id });
        if (!silent) {
          if (done) {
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
        }
      } catch (err) {
        rollback();
        toast.error(getErrorMessage(err));
      } finally {
        await invalidate();
      }
    },
    [qc, complete, reopen, invalidate],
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
