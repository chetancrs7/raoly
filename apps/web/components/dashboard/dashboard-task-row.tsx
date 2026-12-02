'use client';

import type { Project, Task } from '@pm/shared';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import Link from 'next/link';

import { ProjectDot } from '@/components/projects/project-dot';
import { TaskCheckbox } from '@/components/tasks/task-checkbox';
import { formatDue } from '@/lib/tasks';
import { cn } from '@/lib/utils';

/** "Overdue 2d" for a late task (Main.html), else the usual due label. */
function dueLabel(task: Task, now: Date): { label: string; overdue: boolean } | null {
  const due = formatDue(task.dueAt, task.status, now);
  if (!due || !task.dueAt) return null;
  if (due.tone !== 'overdue') return { label: due.label, overdue: false };
  const days = differenceInCalendarDays(now, parseISO(task.dueAt));
  return { label: days > 0 ? `Overdue ${String(days)}d` : 'Overdue', overdue: true };
}

/** Main.html "Due today" row: checkbox, title, project, due. */
export function DashboardTaskRow({
  task,
  project,
  now,
}: {
  task: Task;
  project: Project | undefined;
  now: Date;
}) {
  const due = dueLabel(task, now);
  return (
    <li className="flex flex-wrap items-center gap-3 border-t border-divider px-1 py-3">
      <TaskCheckbox task={task} size="sm" />
      <Link
        href={`/tasks/${task.id}`}
        className="min-w-0 flex-[1_1_200px] truncate rounded-control text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        {task.title}
      </Link>
      <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
        <ProjectDot color={project?.color ?? null} />
        <span className="truncate">{project?.name ?? '…'}</span>
      </span>
      {due && (
        <span
          className={cn(
            'w-[76px] text-right text-xs tabular-nums',
            due.overdue ? 'text-coral' : 'text-ink-muted',
          )}
        >
          {due.label}
        </span>
      )}
    </li>
  );
}
