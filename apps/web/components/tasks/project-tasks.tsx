'use client';

import { useCreateTask, useListTasks } from '@pm/api-client';
import type { Project } from '@pm/shared';
import { ChevronDown, Plus } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useId, useState } from 'react';
import { toast } from 'sonner';

import { ProjectGoogleTasksBadge } from '@/components/google-tasks/google-tasks-indicators';
import { useFirstPaint } from '@/components/motion/stagger';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import { isClosed, nestTasks } from '@/lib/tasks';
import { cn } from '@/lib/utils';

import { TaskRow } from './task-row';
import { StaleDataBanner, TasksErrorState } from './tasks-states';
import { useInvalidateTasks } from './use-task-mutations';

/**
 * The project page's Tasks tab (Project.html): "+ Add a task", the open
 * tasks with subtasks indented, then a collapsible "Completed (n)".
 */
export function ProjectTasks({ project }: { project: Project }) {
  const tasks = useListTasks({ projectId: project.id, pageSize: 100 });
  const [doneOpen, setDoneOpen] = useState(false);
  const completedId = useId();

  const items = tasks.data?.items ?? [];
  const open = nestTasks(items.filter((t) => !isClosed(t)));
  // Rows stagger in the first time they show (the list mounts before they load).
  const firstPaint = useFirstPaint(open.length > 0);
  const done = items.filter((t) => t.status === 'done');

  return (
    <section
      role="tabpanel"
      aria-label="Tasks"
      className="w-full max-w-[760px] rounded-card border border-border bg-surface pt-2 pb-3"
    >
      <div className="flex items-center gap-3 px-5 py-3.5">
        <h2 className="min-w-0 flex-1 truncate font-display text-xl font-medium">{project.name}</h2>
        <ProjectGoogleTasksBadge project={project} />
        {tasks.data && (
          <span className="text-xs text-ink-muted">
            {open.length} open · {done.length} done
          </span>
        )}
      </div>

      {tasks.isError && tasks.data && (
        <div className="px-5 pb-2">
          <StaleDataBanner
            retrying={tasks.isRefetching}
            onRetry={() => {
              void tasks.refetch();
            }}
          />
        </div>
      )}
      <AddTaskRow projectId={project.id} />

      {tasks.isPending && (
        <div className="flex flex-col gap-3 px-5 py-3">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-6 w-1/2" />
        </div>
      )}
      {tasks.isError && !tasks.data && (
        <div className="px-5 py-3">
          <TasksErrorState
            error={tasks.error}
            retrying={tasks.isRefetching}
            onRetry={() => {
              void tasks.refetch();
            }}
          />
        </div>
      )}
      {tasks.isSuccess && open.length === 0 && (
        <p className="px-5 py-6 text-center text-[13px] text-ink-muted">
          {items.length === 0
            ? 'No tasks yet. Add the first one above.'
            : 'Nothing open — enjoy the quiet.'}
        </p>
      )}
      <ul>
        <AnimatePresence initial={false}>
          {open.map(({ task, subtasks }, i) => (
            <TaskRow
              key={task.id}
              task={task}
              subtasks={subtasks}
              enterIndex={firstPaint ? i : undefined}
            />
          ))}
        </AnimatePresence>
      </ul>

      {done.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={doneOpen}
            aria-controls={completedId}
            onClick={() => {
              setDoneOpen((v) => !v);
            }}
            className="mt-2 flex w-full items-center gap-2.5 border-t border-border px-5 pt-3.5 pb-2 text-sm font-medium text-ink-muted transition-colors duration-160 hover:text-ink"
          >
            <ChevronDown
              aria-hidden
              strokeWidth={1.8}
              className={cn('size-4 transition-transform duration-160', !doneOpen && '-rotate-90')}
            />
            Completed ({done.length})
          </button>
          {doneOpen && (
            <ul id={completedId}>
              {done.map((t) => (
                <TaskRow key={t.id} task={t} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/** Project.html's mint "+ Add a task" row; turns into an input until Escape. */
function AddTaskRow({ projectId }: { projectId: string }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const inputId = useId();
  const create = useCreateTask();
  const invalidate = useInvalidateTasks();

  if (!adding) {
    return (
      <button
        type="button"
        onClick={() => {
          setAdding(true);
        }}
        className="flex w-full items-center gap-3.5 px-5 py-3 text-left text-sm font-medium text-mint transition-colors duration-160 hover:bg-white/[0.02]"
      >
        <Plus className="size-[22px]" strokeWidth={1.8} aria-hidden />
        Add a task
      </button>
    );
  }

  async function submit() {
    const value = title.trim();
    if (!value) return;
    try {
      await create.mutateAsync({ data: { projectId, title: value } });
      setTitle('');
      toast.success('Task added', { description: value });
      await invalidate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="flex items-center gap-3.5 px-5 py-2"
    >
      <Plus className="size-[22px] shrink-0 text-mint" strokeWidth={1.8} aria-hidden />
      <label htmlFor={inputId} className="sr-only">
        New task
      </label>
      <input
        id={inputId}
        autoFocus
        value={title}
        maxLength={300}
        disabled={create.isPending}
        placeholder="Task title, then Enter (Esc to close)"
        onChange={(e) => {
          setTitle(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setAdding(false);
        }}
        onBlur={() => {
          if (title.trim() === '') setAdding(false);
        }}
        className="h-10 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-muted"
      />
    </form>
  );
}
