'use client';

import { useCreateTask, useGetProject, useGetTask, useListTasks } from '@pm/api-client';
import type { Project, Task } from '@pm/shared';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { Pencil, Play, Plus, Target, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { DriveFilesCard } from '@/components/drive/drive-files-card';
import { TaskGoogleTasksStatus } from '@/components/google-tasks/google-tasks-indicators';
import { formatBudget } from '@/components/projects/project-dot';
import { TaskTimeline } from '@/components/task-timeline/task-timeline';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getErrorMessage, isNotFound } from '@/lib/api-error';
import { formatDue, formatMinutes, STATUS_LABEL } from '@/lib/tasks';
import { cn } from '@/lib/utils';

import { DeleteTaskDialog } from './delete-task-dialog';
import { TaskActionsMenu } from './task-actions-menu';
import { TaskCheckbox } from './task-checkbox';
import { DuePill, PriorityChip, StatusChip, TagChips } from './task-chips';
import { BlockedByList, BlockingList } from './task-dependencies';
import { TaskDialog } from './task-dialog';
import { TasksErrorState } from './tasks-states';
import { TimeBlockControl } from './time-block-control';
import { useInvalidateTasks } from './use-task-mutations';

/** docs/design TaskDetail.html, with the parts the API has today. */
export function TaskDetail({ id }: { id: string }) {
  const task = useGetTask(id);

  useEffect(() => {
    if (task.data) document.title = `${task.data.title} · Raoly`;
  }, [task.data]);

  if (task.isPending) return <TaskDetailSkeleton />;
  if (task.isError) {
    if (isNotFound(task.error)) return <TaskNotFound />;
    return (
      <TasksErrorState
        error={task.error}
        retrying={task.isRefetching}
        onRetry={() => {
          void task.refetch();
        }}
      />
    );
  }
  return <TaskView task={task.data} />;
}

function TaskView({ task }: { task: Task }) {
  const router = useRouter();
  const project = useGetProject(task.projectId);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const leave = () => {
    router.push(`/projects/${task.projectId}`);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <nav
          aria-label="Breadcrumb"
          className="min-w-0 flex-[1_1_300px] truncate text-[13px] text-ink-muted"
        >
          <Link href={`/projects/${task.projectId}`} className="hover:text-ink">
            {project.data?.name ?? 'Project'}
          </Link>
          <span aria-hidden className="mx-1.5">
            ›
          </span>
          {STATUS_LABEL[task.status]}
          <span aria-hidden className="mx-1.5">
            ›
          </span>
          <span aria-current="page" className="text-ink">
            {task.title}
          </span>
        </nav>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setEditOpen(true);
          }}
        >
          <Pencil strokeWidth={1.6} aria-hidden /> Edit
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setDeleteOpen(true);
          }}
        >
          Delete
        </Button>
        <Button variant="secondary" size="icon-sm" asChild>
          <Link href="/tasks" aria-label="Close task">
            <X strokeWidth={1.6} aria-hidden />
          </Link>
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <TaskCheckbox task={task} />
        <h1
          className={cn(
            'min-w-0 flex-[1_1_360px] font-display text-[32px] leading-tight font-normal break-words',
            task.status === 'done' && 'text-ink-muted line-through',
          )}
        >
          {task.title}
        </h1>
        <Tooltip>
          <TooltipTrigger asChild>
            <span tabIndex={0} className="rounded-control">
              <Button disabled>
                <Play strokeWidth={1.6} aria-hidden /> Start timer
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>Comes with time tracking</TooltipContent>
        </Tooltip>
        {task.status !== 'done' && task.status !== 'cancelled' && (
          <Button variant="secondary" asChild>
            <Link href={`/focus?taskId=${task.id}`}>
              <Target strokeWidth={1.6} aria-hidden /> Focus
            </Link>
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[3_1_480px] flex-col gap-5">
          <Card title="Description">
            {task.description ? (
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-[#D6D5CF]">
                {task.description}
              </p>
            ) : (
              <p className="text-sm text-ink-faint">
                No notes yet.{' '}
                <button
                  type="button"
                  className="text-ink-muted underline underline-offset-2 hover:text-ink"
                  onClick={() => {
                    setEditOpen(true);
                  }}
                >
                  Add some
                </button>
              </p>
            )}
          </Card>
          {task.parentTaskId ? (
            <ParentCard parentId={task.parentTaskId} />
          ) : (
            <Checklist task={task} />
          )}
          <DriveFilesCard parent="task" id={task.id} />
          <TaskTimeline taskId={task.id} />
        </div>
        <DetailsPanel task={task} project={project.data} />
      </div>

      <TaskDialog open={editOpen} onOpenChange={setEditOpen} task={task} />
      <DeleteTaskDialog
        task={task}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={leave}
      />
    </>
  );
}

function Card({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3.5 rounded-card border border-border bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-medium">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Subtasks as the design's checklist: progress, rows, and an inline "+ Add subtask". */
function Checklist({ task }: { task: Task }) {
  const subtasks = useListTasks({ parentTaskId: task.id, pageSize: 100 });
  const items = subtasks.data?.items ?? [];
  const done = items.filter((s) => s.status === 'done').length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;

  return (
    <Card
      title={items.length ? `Checklist · ${String(done)} of ${String(items.length)}` : 'Checklist'}
      aside={items.length ? <span className="text-[13px] text-ink-muted">{pct}%</span> : null}
    >
      {items.length > 0 && (
        <div
          role="progressbar"
          aria-label="Subtasks done"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1 overflow-hidden rounded-full bg-[#2A2A2A]"
        >
          <div
            className="h-full rounded-full bg-butter transition-[width] duration-240 ease-raoly"
            style={{ width: `${String(pct)}%` }}
          />
        </div>
      )}
      {subtasks.isPending && <Skeleton className="h-8 w-full" />}
      {subtasks.isError && (
        <p className="text-sm text-coral">
          Couldn’t load subtasks.{' '}
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() => {
              void subtasks.refetch();
            }}
          >
            Retry
          </button>
        </p>
      )}
      {items.length > 0 && (
        <ul className="flex flex-col">
          {items.map((s) => (
            <li key={s.id} className="group flex min-h-10 items-center gap-3">
              <TaskCheckbox task={s} size="sm" />
              <Link
                href={`/tasks/${s.id}`}
                className={cn(
                  'min-w-0 flex-1 truncate text-sm hover:underline hover:underline-offset-4',
                  s.status === 'done' && 'text-ink-faint line-through',
                )}
              >
                {s.title}
              </Link>
              {s.status !== 'done' && <DuePill task={s} />}
              <TaskActionsMenu
                task={s}
                className="opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100 sm:aria-expanded:opacity-100"
              />
            </li>
          ))}
        </ul>
      )}
      <AddSubtask parent={task} />
    </Card>
  );
}

function AddSubtask({ parent }: { parent: Task }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const create = useCreateTask();
  const invalidate = useInvalidateTasks();

  if (!adding) {
    return (
      <Button
        variant="dashed"
        size="sm"
        className="self-start"
        onClick={() => {
          setAdding(true);
        }}
      >
        <Plus strokeWidth={1.8} aria-hidden /> Add subtask
      </Button>
    );
  }

  async function submit() {
    const value = title.trim();
    if (!value) return;
    try {
      await create.mutateAsync({
        data: { projectId: parent.projectId, parentTaskId: parent.id, title: value },
      });
      setTitle('');
      toast.success('Subtask added', { description: value });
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
      className="flex items-center gap-2"
    >
      <label htmlFor={`subtask-${parent.id}`} className="sr-only">
        New subtask
      </label>
      <input
        id={`subtask-${parent.id}`}
        autoFocus
        value={title}
        maxLength={300}
        disabled={create.isPending}
        placeholder="Subtask title, then Enter"
        onChange={(e) => {
          setTitle(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setAdding(false);
        }}
        className="h-10 min-w-0 flex-1 rounded-[12px] border border-input bg-canvas px-3 text-sm outline-none focus-visible:border-ring"
      />
      <Button type="submit" size="sm" disabled={create.isPending || title.trim() === ''}>
        Add
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          setAdding(false);
        }}
      >
        Done
      </Button>
    </form>
  );
}

/** A subtask can't have its own subtasks (two levels): link up to the parent instead. */
function ParentCard({ parentId }: { parentId: string }) {
  const parent = useGetTask(parentId);
  return (
    <Card title="Part of">
      {parent.data ? (
        <Link href={`/tasks/${parent.data.id}`} className="text-sm hover:underline">
          {parent.data.title}
        </Link>
      ) : (
        <Skeleton className="h-5 w-48" />
      )}
    </Card>
  );
}

/** A Details row. `list` rows hold several lines, so the label sits at the top. */
function Prop({
  label,
  list = false,
  children,
}: {
  label: string;
  list?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex min-h-10 gap-3 text-[13px]', list ? 'items-start' : 'items-center')}>
      <span className={cn('w-28 shrink-0 text-ink-muted', list && 'pt-3')}>{label}</span>
      <span
        className={cn(
          'flex min-w-0 flex-wrap items-center gap-1.5',
          list && 'min-h-10 flex-1 items-center',
        )}
      >
        {children}
      </span>
    </div>
  );
}

function DetailsPanel({ task, project }: { task: Task; project: Project | undefined }) {
  const due = formatDue(task.dueAt, task.status);
  return (
    <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-1 rounded-card border border-border bg-surface p-5">
      <h2 className="mb-2 font-display text-base font-medium">Details</h2>
      <Prop label="Status">
        <StatusChip status={task.status} />
      </Prop>
      <Prop label="Priority">
        <PriorityChip priority={task.priority} />
      </Prop>
      <Prop label="Tags">
        {task.tags?.length ? (
          <TagChips tags={task.tags} max={20} />
        ) : (
          <span className="text-ink-faint">None</span>
        )}
      </Prop>
      <Prop label="Due">
        {due ? (
          <span
            className={cn(
              due.tone === 'overdue' && 'text-coral',
              due.tone === 'today' && 'text-sky',
            )}
          >
            {due.label}
            {due.tone === 'overdue' && ' · overdue'}
          </span>
        ) : (
          <span className="text-ink-faint">No due date</span>
        )}
      </Prop>
      <Prop label="Time block">
        <TimeBlockControl task={task} />
      </Prop>
      <Prop label="Estimate">
        {task.estimatedMinutes != null ? (
          <span>
            {formatMinutes(task.estimatedMinutes)}
            {project?.budgetMinutes != null &&
              ` · counts toward ${formatBudget(project.budgetMinutes)} budget`}
          </span>
        ) : (
          <span className="text-ink-faint">Not estimated</span>
        )}
      </Prop>
      <Prop label="Project">
        <Link href={`/projects/${task.projectId}`} className="truncate hover:underline">
          {project?.name ?? '…'}
        </Link>
      </Prop>
      <div className="my-3 h-px bg-border" />
      <h2 className="mb-2 font-display text-base font-medium">Connections</h2>
      <Prop label="Google Tasks">
        <TaskGoogleTasksStatus task={task} project={project} />
      </Prop>
      <Prop label="Blocked by" list>
        <BlockedByList task={task} />
      </Prop>
      <Prop label="Blocking" list>
        <BlockingList taskId={task.id} />
      </Prop>
      <div className="my-3 h-px bg-border" />
      <p className="text-xs text-ink-muted">
        Created {formatDistanceToNow(parseISO(task.createdAt), { addSuffix: true })} · Updated{' '}
        {formatDistanceToNow(parseISO(task.updatedAt), { addSuffix: true })}
        {task.completedAt &&
          ` · Completed ${formatDistanceToNow(parseISO(task.completedAt), { addSuffix: true })}`}
      </p>
    </aside>
  );
}

function TaskNotFound() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border-strong p-12 text-center">
      <h1 className="font-display text-2xl font-normal">Task not found</h1>
      <p className="max-w-sm text-sm text-ink-muted">
        It was deleted, or it belongs to another account.
      </p>
      <Button variant="secondary" asChild className="mt-2">
        <Link href="/tasks">Back to tasks</Link>
      </Button>
    </div>
  );
}

function TaskDetailSkeleton() {
  return (
    <div aria-busy aria-label="Loading task" className="flex flex-col gap-5">
      <Skeleton className="h-4 w-64" />
      <div className="flex items-center gap-3">
        <Skeleton className="size-[22px] rounded-full" />
        <Skeleton className="h-9 w-80" />
      </div>
      <div className="flex flex-wrap gap-5">
        <Skeleton className="h-48 flex-[3_1_480px] rounded-card" />
        <Skeleton className="h-72 flex-[1_1_320px] rounded-card" />
      </div>
    </div>
  );
}
