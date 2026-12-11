'use client';

import { useDraggable } from '@dnd-kit/core';
import { useListProjects, useListTasks } from '@pm/api-client';
import type { Task } from '@pm/shared';
import { CalendarPlus, GripVertical } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';

import { ProjectDot } from '@/components/projects/project-dot';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDue, isClosed } from '@/lib/tasks';
import { cn } from '@/lib/utils';

import { useBlockAccess } from './use-time-blocks';

/** Draggable ids: `task:<id>`; drop targets: `slot:<iso>`. */
export const TASK_DRAG_PREFIX = 'task:';

/** Open tasks without a time block, soonest due first, then the rest. */
export function useUnscheduledTasks() {
  const list = useListTasks({ pageSize: 100 });
  const tasks = useMemo(
    () =>
      (list.data?.items ?? [])
        .filter((t) => !isClosed(t) && !t.googleCalendarEventId)
        .sort((a, b) => (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999')),
    [list.data],
  );
  return { list, tasks };
}

/**
 * Views.html: "Unscheduled tasks sit in a tray below the week; drag one
 * onto a slot to create a Calendar event." Each chip also has a Schedule
 * button, for keyboards and touch.
 */
export function UnscheduledTray({ onSchedule }: { onSchedule: (task: Task) => void }) {
  const access = useBlockAccess();
  const { list, tasks } = useUnscheduledTasks();
  const projects = useListProjects({ pageSize: 100 });
  const projectById = new Map((projects.data?.items ?? []).map((p) => [p.id, p]));
  const canBlock = access === 'ready';

  return (
    <section
      aria-labelledby="tray-heading"
      className="flex flex-col gap-2.5 border-t border-divider pt-3.5"
    >
      <div className="flex flex-wrap items-baseline gap-2">
        <h3 id="tray-heading" className="font-display text-base font-medium">
          Unscheduled
        </h3>
        <span className="text-xs text-ink-muted">
          {list.data
            ? `${String(tasks.length)} open ${tasks.length === 1 ? 'task' : 'tasks'} · `
            : ''}
          {canBlock
            ? 'Drag one onto a slot to create a Calendar event.'
            : 'Time blocks need permission to create calendar events.'}
        </span>
        {!canBlock && access !== 'loading' && (
          <Link
            href="/settings/integrations"
            className="text-xs text-ink underline underline-offset-4"
          >
            {access === 'not_connected' ? 'Connect Google' : 'Reconnect Google'}
          </Link>
        )}
      </div>
      {list.isPending ? (
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-10 w-48 rounded-[12px]" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <p className="text-[13px] text-ink-muted">Every open task has a time block.</p>
      ) : (
        <ul
          aria-label="Unscheduled tasks"
          // When the chips' buttons are disabled nothing inside can take
          // focus, so the list itself does: it scrolls once it's taller
          // than 11rem.
          tabIndex={canBlock ? undefined : 0}
          className="flex max-h-44 flex-wrap gap-2 overflow-y-auto rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {tasks.map((t) => (
            <TrayChip
              key={t.id}
              task={t}
              projectColor={projectById.get(t.projectId)?.color ?? null}
              disabled={!canBlock}
              onSchedule={onSchedule}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function TrayChip({
  task,
  projectColor,
  disabled,
  onSchedule,
}: {
  task: Task;
  projectColor: string | null;
  disabled: boolean;
  onSchedule: (task: Task) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `${TASK_DRAG_PREFIX}${task.id}`,
    disabled,
  });
  const due = formatDue(task.dueAt, task.status);
  return (
    <li
      ref={setNodeRef}
      className={cn(
        'flex max-w-72 items-center gap-1.5 rounded-[12px] border border-[#2C4A37] bg-raised py-1.5 pr-1 pl-1.5 text-[13px]',
        isDragging && 'opacity-40',
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        disabled={disabled}
        aria-label={`Drag “${task.title}” onto the calendar`}
        className="cursor-grab touch-none rounded p-0.5 text-ink-faint outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing disabled:cursor-not-allowed"
      >
        <GripVertical className="size-4" strokeWidth={1.6} aria-hidden />
      </button>
      <ProjectDot color={projectColor} />
      <span className="min-w-0 flex-1 truncate">{task.title}</span>
      {due && (
        <span
          className={cn(
            'shrink-0 text-xs',
            due.tone === 'overdue' ? 'text-coral' : 'text-ink-faint',
          )}
        >
          {due.label}
        </span>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        className="size-7"
        disabled={disabled}
        aria-label={`Block time for “${task.title}”`}
        onClick={() => {
          onSchedule(task);
        }}
      >
        <CalendarPlus strokeWidth={1.6} aria-hidden />
      </Button>
    </li>
  );
}
