'use client';

import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { Project, Task, TaskStatus } from '@pm/shared';
import Link from 'next/link';
import { useState } from 'react';

import { ProjectDot } from '@/components/projects/project-dot';
import { isTaskStatus, STATUS_LABEL } from '@/lib/tasks';
import { cn } from '@/lib/utils';

import { TaskCheckbox } from './task-checkbox';
import { DuePill, PriorityChip, TagChips } from './task-chips';
import { StaleDataBanner, TasksEmptyState, TasksErrorState } from './tasks-states';
import { useFilteredTasks, useTaskFilters } from './use-task-filters';
import { useMoveTask } from './use-task-mutations';

const COLUMNS: TaskStatus[] = ['todo', 'in_progress', 'blocked', 'done'];

// Column accents follow the status chips: in progress butter, blocked coral, done mint.
const COLUMN_DOT: Record<TaskStatus, string> = {
  todo: 'bg-ink-faint',
  in_progress: 'bg-butter',
  blocked: 'bg-coral',
  done: 'bg-mint',
  cancelled: 'bg-ink-faint',
};

/**
 * Kanban: drag a card to another column to change its status (optimistic,
 * rolled back with a toast if the API refuses). Shows top-level tasks;
 * subtasks live under their parent in the list view and on the task page.
 * Cancelled tasks have no column. No manual ordering within a column.
 */
export function TasksKanban() {
  const filters = useTaskFilters();
  const { tasks, projects } = useFilteredTasks(filters);
  const move = useMoveTask();
  const [active, setActive] = useState<Task | null>(null);
  // A 6px threshold keeps clicks (title link, checkbox) from starting a drag.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  if (tasks.isPending) return <KanbanSkeleton />;
  // Full error panel only when nothing has loaded; otherwise keep the data.
  if (tasks.isError && !tasks.data) {
    return (
      <TasksErrorState
        error={tasks.error}
        retrying={tasks.isRefetching}
        onRetry={() => {
          void tasks.refetch();
        }}
      />
    );
  }

  const roots = tasks.data.items.filter((t) => t.parentTaskId === null);
  if (roots.every((t) => t.status === 'cancelled')) {
    if (filters.hasNarrowing) return <TasksEmptyState kind="filtered" />;
    return <TasksEmptyState kind={tasks.data.total === 0 ? 'none' : 'quiet'} />;
  }
  const subtaskCount = new Map<string, number>();
  for (const t of tasks.data.items) {
    if (t.parentTaskId)
      subtaskCount.set(t.parentTaskId, (subtaskCount.get(t.parentTaskId) ?? 0) + 1);
  }
  const projectById = new Map((projects.data?.items ?? []).map((p) => [p.id, p]));

  function onDragStart(e: DragStartEvent) {
    setActive(roots.find((t) => t.id === e.active.id) ?? null);
  }

  function onDragEnd(e: DragEndEvent) {
    setActive(null);
    const task = roots.find((t) => t.id === e.active.id);
    const target = e.over?.id;
    if (!task || !isTaskStatus(target) || task.status === target) return;
    void move(task, target);
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActive(null);
      }}
    >
      {tasks.isError && (
        <StaleDataBanner
          retrying={tasks.isRefetching}
          onRetry={() => {
            void tasks.refetch();
          }}
        />
      )}
      {/* Columns scroll sideways on narrow screens (Foundations: one per screen). */}
      <div className="-mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-2 lg:grid lg:snap-none lg:grid-cols-4 lg:overflow-visible">
        {COLUMNS.map((status) => (
          <Column
            key={status}
            status={status}
            tasks={roots.filter((t) => t.status === status)}
            projectById={projectById}
            subtaskCount={subtaskCount}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 160, easing: 'cubic-bezier(.2,.8,.2,1)' }}>
        {active ? (
          <CardBody
            task={active}
            project={projectById.get(active.projectId)}
            subtasks={subtaskCount.get(active.id) ?? 0}
            overlay
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function Column({
  status,
  tasks,
  projectById,
  subtaskCount,
}: {
  status: TaskStatus;
  tasks: Task[];
  projectById: Map<string, Project>;
  subtaskCount: Map<string, number>;
}) {
  // The whole column is the drop target, so an empty column still accepts cards.
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const headingId = `kanban-${status}`;
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={cn(
        'flex w-[85%] shrink-0 snap-start flex-col gap-3 rounded-card border bg-surface p-3 transition-colors duration-160 sm:w-72 lg:w-auto',
        isOver ? 'border-ink-faint bg-inner-card' : 'border-border',
      )}
    >
      <div className="flex items-center gap-2 px-2 pt-1">
        <span aria-hidden className={cn('size-2 rounded-full', COLUMN_DOT[status])} />
        <h2 id={headingId} className="flex-1 font-display text-[17px] font-medium">
          {STATUS_LABEL[status]}
        </h2>
        <span className="text-xs text-ink-muted">{tasks.length}</span>
      </div>
      <ul className="flex min-h-24 flex-col gap-2">
        {tasks.map((t) => (
          <DraggableCard
            key={t.id}
            task={t}
            project={projectById.get(t.projectId)}
            subtasks={subtaskCount.get(t.id) ?? 0}
          />
        ))}
        {tasks.length === 0 && (
          <li className="flex flex-1 items-center justify-center rounded-inner border border-dashed border-border-strong py-6 text-xs text-ink-faint">
            Drop here
          </li>
        )}
      </ul>
    </section>
  );
}

function DraggableCard({
  task,
  project,
  subtasks,
}: {
  task: Task;
  project: Project | undefined;
  subtasks: number;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id });
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      // dnd-kit makes the card a role="button"; describe what dragging does.
      aria-roledescription="Draggable task"
      aria-label={`${task.title}. Drag to another column to change its status.`}
      className={cn('cursor-grab touch-none active:cursor-grabbing', isDragging && 'opacity-40')}
    >
      <CardBody task={task} project={project} subtasks={subtasks} />
    </li>
  );
}

function CardBody({
  task,
  project,
  subtasks,
  overlay = false,
}: {
  task: Task;
  project: Project | undefined;
  subtasks: number;
  overlay?: boolean;
}) {
  const done = task.status === 'done';
  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 rounded-inner border border-border bg-raised p-3.5 transition-colors duration-160 hover:border-border-strong',
        overlay && 'rotate-2 border-border-strong shadow-2xl',
      )}
    >
      <div className="flex items-start gap-3">
        <TaskCheckbox task={task} size="sm" className="mt-0.5" />
        <Link
          href={`/tasks/${task.id}`}
          className={cn(
            'min-w-0 flex-1 text-sm leading-snug hover:underline hover:underline-offset-4',
            done && 'text-ink-faint line-through',
          )}
        >
          {task.title}
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
        {(task.priority === 'high' || task.priority === 'urgent') && (
          <PriorityChip priority={task.priority} />
        )}
        {!done && <DuePill task={task} />}
        <TagChips tags={task.tags} max={1} />
      </div>
      <div className="flex items-center gap-2 text-xs text-ink-muted">
        {project && (
          <>
            <ProjectDot color={project.color} />
            <span className="min-w-0 truncate">{project.name}</span>
          </>
        )}
        {subtasks > 0 && (
          <span className="ml-auto shrink-0">
            {subtasks} {subtasks === 1 ? 'subtask' : 'subtasks'}
          </span>
        )}
      </div>
    </div>
  );
}

function KanbanSkeleton() {
  return (
    <div aria-busy aria-label="Loading tasks" className="grid gap-4 lg:grid-cols-4">
      {COLUMNS.map((s) => (
        <div
          key={s}
          className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3"
        >
          <div className="h-6 w-28 animate-pulse rounded-md bg-raised" />
          {[0, 1].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-inner bg-raised" />
          ))}
        </div>
      ))}
    </div>
  );
}
