'use client';

import {
  ApiClientError,
  useAddTaskDependency,
  useListTaskDependencies,
  useListTasks,
  useRemoveTaskDependency,
} from '@pm/api-client';
import { type Task, type TaskDepSummary, zApiError } from '@pm/shared';
import { Lock, Plus, Search, X } from 'lucide-react';
import Link from 'next/link';
import { type KeyboardEvent, useDeferredValue, useId, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getErrorMessage } from '@/lib/api-error';
import { isClosed } from '@/lib/tasks';
import { cn } from '@/lib/utils';

import { PriorityChip, StatusChip } from './task-chips';
import { useInvalidateTasks } from './use-task-mutations';

const blockedLabel = (n: number) => `Blocked by ${String(n)} open task${n === 1 ? '' : 's'}`;

/**
 * The lock on list rows and board cards: the task waits on open tasks.
 * Orange, not coral: coral already means overdue. It's a hint, not a lock-out;
 * the task can still be moved and completed.
 */
export function BlockedLock({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn('inline-flex shrink-0 items-center text-orange', className)}>
          <Lock className="size-3.5" strokeWidth={1.8} aria-hidden />
          <span className="sr-only">{blockedLabel(count)}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{blockedLabel(count)}</TooltipContent>
    </Tooltip>
  );
}

/** The task page's "Blocked by" row: its blockers, remove, and "Add blocker". */
export function BlockedByList({ task }: { task: Task }) {
  const deps = useListTaskDependencies(task.id);
  const remove = useRemoveTaskDependency();
  const invalidate = useInvalidateTasks();
  const [picking, setPicking] = useState(false);

  async function removeBlocker(blocker: TaskDepSummary) {
    try {
      await remove.mutateAsync({ id: task.id, dependsOnTaskId: blocker.id });
      toast.success('Blocker removed', { description: blocker.title });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      await invalidate();
    }
  }

  if (deps.isPending) return <Skeleton className="h-6 w-40" />;
  if (deps.isError) return <LoadError onRetry={() => void deps.refetch()} />;

  const { blockedBy, blocking } = deps.data;
  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5 py-1.5">
      {blockedBy.length > 0 && (
        <ul className="flex flex-col gap-1">
          {blockedBy.map((b) => (
            <li key={b.id} className="flex min-w-0 items-center gap-2">
              <DepLink dep={b} />
              <StatusChip status={b.status} />
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7 shrink-0 rounded-[8px] text-ink-muted"
                disabled={remove.isPending}
                aria-label={`Remove blocker ${b.title}`}
                onClick={() => void removeBlocker(b)}
              >
                <X className="size-3.5" strokeWidth={1.8} aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2">
        {blockedBy.length === 0 && <span className="text-ink-faint">Nothing</span>}
        <Button
          variant="dashed"
          size="sm"
          className="h-7 px-2.5 text-xs"
          onClick={() => {
            setPicking(true);
          }}
        >
          <Plus className="size-3.5" strokeWidth={1.8} aria-hidden /> Add blocker
        </Button>
      </div>
      {picking && (
        <BlockerPicker
          task={task}
          exclude={new Set([...blockedBy, ...blocking].map((d) => d.id))}
          onOpenChange={setPicking}
        />
      )}
    </div>
  );
}

/** The task page's "Blocking" row: what's waiting on this task. */
export function BlockingList({ taskId }: { taskId: string }) {
  const deps = useListTaskDependencies(taskId);
  if (deps.isPending) return <Skeleton className="h-6 w-40" />;
  if (deps.isError) return <LoadError onRetry={() => void deps.refetch()} />;
  const { blocking } = deps.data;
  if (blocking.length === 0) return <span className="text-ink-faint">Nothing waits on this</span>;
  return (
    <ul className="flex w-full min-w-0 flex-col gap-1 py-1.5">
      {blocking.map((b) => (
        <li key={b.id} className="flex min-w-0 items-center gap-2">
          <DepLink dep={b} />
          <StatusChip status={b.status} />
        </li>
      ))}
    </ul>
  );
}

function DepLink({ dep }: { dep: TaskDepSummary }) {
  return (
    <Link
      href={`/tasks/${dep.id}`}
      className={cn(
        'min-w-0 flex-1 truncate hover:underline hover:underline-offset-4',
        isClosed(dep) && 'text-ink-faint line-through',
      )}
    >
      {dep.title}
    </Link>
  );
}

/** A 409's message without the per-field detail (the picker already says which task). */
function conflictMessage(err: unknown): string | null {
  if (!(err instanceof ApiClientError) || err.status !== 409) return null;
  const parsed = zApiError.safeParse(err.body);
  return parsed.success ? parsed.data.error.message : null;
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <span className="text-coral">
      Couldn’t load.{' '}
      <button type="button" className="underline underline-offset-2" onClick={onRetry}>
        Retry
      </button>
    </span>
  );
}

/**
 * Search the project's open tasks and pick one as a blocker. Leaves out the
 * task itself, its current blockers and the tasks it already blocks (those
 * would loop straight back); a longer loop is refused by the API with a toast.
 */
function BlockerPicker({
  task,
  exclude,
  onOpenChange,
}: {
  task: Task;
  exclude: Set<string>;
  onOpenChange: (open: boolean) => void;
}) {
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query.trim());
  const [active, setActive] = useState(0);
  const listId = useId();
  const list = useListTasks({
    projectId: task.projectId,
    search: search || undefined,
    pageSize: 100,
  });
  const add = useAddTaskDependency();
  const invalidate = useInvalidateTasks();

  const options = useMemo(
    () =>
      (list.data?.items ?? []).filter(
        (t) => t.id !== task.id && !exclude.has(t.id) && !isClosed(t),
      ),
    [list.data, task.id, exclude],
  );
  const current = Math.min(active, Math.max(0, options.length - 1));
  const currentTask = options.at(current);

  async function pick(blocker: Task) {
    if (add.isPending) return;
    try {
      await add.mutateAsync({ id: task.id, data: { dependsOnTaskId: blocker.id } });
      toast.success('Blocker added', { description: blocker.title });
      onOpenChange(false);
    } catch (err) {
      const conflict = conflictMessage(err);
      if (conflict?.includes('cycle')) {
        toast.error('That would make a loop', {
          description: `“${blocker.title}” already waits on “${task.title}”, directly or through other tasks.`,
        });
      } else {
        toast.error(conflict ?? getErrorMessage(err));
      }
    } finally {
      await invalidate();
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((current + step + options.length) % Math.max(1, options.length));
    } else if (e.key === 'Enter' && currentTask) {
      e.preventDefault();
      void pick(currentTask);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-3">
        <DialogHeader>
          <DialogTitle>Add a blocker</DialogTitle>
          <DialogDescription>
            “{task.title}” waits until the task you pick is done. Only open tasks in the same
            project can block it.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint"
            strokeWidth={1.6}
            aria-hidden
          />
          <Input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search this project’s tasks…"
            aria-label="Search tasks"
            aria-controls={listId}
            aria-activedescendant={currentTask ? `${listId}-${currentTask.id}` : undefined}
            className="pl-9"
          />
        </div>
        <ul
          id={listId}
          role="listbox"
          aria-label="Open tasks in this project"
          aria-busy={add.isPending}
          className="-mx-1 flex max-h-72 flex-col gap-0.5 overflow-y-auto"
        >
          {list.isPending ? (
            <li className="px-3 py-2 text-[13px] text-ink-muted">Loading tasks…</li>
          ) : list.isError ? (
            <li className="px-3 py-2 text-[13px] text-coral">Couldn’t load tasks.</li>
          ) : options.length === 0 ? (
            <li className="px-3 py-2 text-[13px] text-ink-muted">
              {search ? 'No open task matches.' : 'No other open tasks in this project.'}
            </li>
          ) : (
            options.map((t, i) => (
              <li
                key={t.id}
                id={`${listId}-${t.id}`}
                role="option"
                aria-selected={i === current}
                onMouseEnter={() => {
                  setActive(i);
                }}
                onClick={() => void pick(t)}
                className={cn(
                  'flex min-h-10 cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm',
                  i === current && 'bg-raised',
                )}
              >
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                {(t.priority === 'high' || t.priority === 'urgent') && (
                  <PriorityChip priority={t.priority} />
                )}
                {t.status !== 'todo' && <StatusChip status={t.status} />}
              </li>
            ))
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
