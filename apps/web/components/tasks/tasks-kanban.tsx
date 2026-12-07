'use client';

import {
  closestCorners,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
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
import { BlockedLock } from './task-dependencies';
import { TaskSelectCheckbox, useIsTaskSelected } from './task-selection';
import { StaleDataBanner, TasksEmptyState, TasksErrorState } from './tasks-states';
import { useFilteredTasks, useTaskFilters } from './use-task-filters';
import { useMoveTask, useReorderColumn } from './use-task-mutations';

const COLUMNS: TaskStatus[] = ['todo', 'in_progress', 'blocked', 'done'];

// Column accents follow the status chips: in progress butter, blocked coral, done mint.
const COLUMN_DOT: Record<TaskStatus, string> = {
  todo: 'bg-ink-faint',
  in_progress: 'bg-butter',
  blocked: 'bg-coral',
  done: 'bg-mint',
  cancelled: 'bg-ink-faint',
};

/** Where a dragged card would land: above or below this card. */
interface DropMark {
  id: string;
  after: boolean;
}

/**
 * Kanban: drag a card to another column to change its status, or, with the
 * board filtered to one project, above or below another card to set its
 * order (positions are per project and status); a line shows where it will
 * land. Both are optimistic and rolled back with a toast if the API refuses.
 * Shows top-level tasks; subtasks live under their parent in the list view
 * and on the task page. Cancelled tasks have no column. Each column scrolls
 * under its own header.
 */
export function TasksKanban() {
  const filters = useTaskFilters();
  const { tasks, projects } = useFilteredTasks(filters);
  const move = useMoveTask();
  const reorderColumn = useReorderColumn();
  const [active, setActive] = useState<Task | null>(null);
  const [mark, setMark] = useState<DropMark | null>(null);
  // A 6px threshold keeps clicks (title link, checkbox) from starting a drag.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const projectId = filters.projectId;
  const canReorder = Boolean(projectId);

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
  const column = (status: TaskStatus) => roots.filter((t) => t.status === status);

  /** Over a card (not the dragged one): above or below its middle. */
  function markFor(e: DragOverEvent | DragEndEvent): DropMark | null {
    const over = e.over;
    const dragged = e.active.rect.current.translated;
    if (!over || !dragged || over.id === e.active.id || !roots.some((t) => t.id === over.id)) {
      return null;
    }
    const middle = dragged.top + dragged.height / 2;
    return { id: String(over.id), after: middle > over.rect.top + over.rect.height / 2 };
  }

  function onDragStart(e: DragStartEvent) {
    setActive(roots.find((t) => t.id === e.active.id) ?? null);
  }

  function onDragOver(e: DragOverEvent) {
    if (canReorder) setMark(markFor(e));
  }

  function onDragEnd(e: DragEndEvent) {
    setActive(null);
    setMark(null);
    const task = roots.find((t) => t.id === e.active.id);
    const over = e.over;
    if (!task || !over || over.id === task.id) return;
    // Over a card, or over a column's empty space.
    const overCard = roots.find((t) => t.id === over.id);
    const target = overCard ? overCard.status : over.id;
    if (!isTaskStatus(target)) return;

    if (!canReorder || !projectId) {
      if (task.status !== target) void move(task, target);
      return;
    }

    const current = column(target).map((t) => t.id);
    const others = current.filter((id) => id !== task.id);
    const dropMark = markFor(e);
    const at =
      overCard && dropMark ? others.indexOf(overCard.id) + (dropMark.after ? 1 : 0) : others.length;
    const next = [...others.slice(0, at), task.id, ...others.slice(at)];
    // Dropped where it was: nothing to save.
    if (task.status === target && next.join() === current.join()) return;
    void reorderColumn(projectId, target, next, task);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActive(null);
        setMark(null);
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
      {!canReorder && (
        <p className="-mt-2 text-xs text-ink-faint">
          Drag between columns to change status. Choose a project to put its tasks in order.
        </p>
      )}
      {/* Columns scroll sideways on narrow screens (Foundations: one per screen). */}
      <div className="-mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-2 lg:grid lg:snap-none lg:grid-cols-4 lg:overflow-visible">
        {COLUMNS.map((status) => (
          <Column
            key={status}
            status={status}
            tasks={column(status)}
            projectById={projectById}
            subtaskCount={subtaskCount}
            canReorder={canReorder}
            mark={mark}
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
  canReorder,
  mark,
}: {
  status: TaskStatus;
  tasks: Task[];
  projectById: Map<string, Project>;
  subtaskCount: Map<string, number>;
  canReorder: boolean;
  mark: DropMark | null;
}) {
  // The whole column is a drop target, so an empty column still accepts cards.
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
      {/* Outside the scrolling list, so it stays put while the cards scroll. */}
      <div className="flex items-center gap-2 px-2 pt-1">
        <span aria-hidden className={cn('size-2 rounded-full', COLUMN_DOT[status])} />
        <h2 id={headingId} className="flex-1 font-display text-[17px] font-medium">
          {STATUS_LABEL[status]}
        </h2>
        <span className="text-xs text-ink-muted">{tasks.length}</span>
      </div>
      <ul className="-mx-1 flex max-h-[calc(100vh-15rem)] min-h-24 flex-col gap-2 overflow-y-auto px-1 py-1">
        {tasks.map((t) => (
          <DraggableCard
            key={t.id}
            task={t}
            project={projectById.get(t.projectId)}
            subtasks={subtaskCount.get(t.id) ?? 0}
            canReorder={canReorder}
            mark={mark?.id === t.id ? (mark.after ? 'after' : 'before') : null}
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

/** A card you can drag, and (for ordering) drop another card above or below. */
function DraggableCard({
  task,
  project,
  subtasks,
  canReorder,
  mark,
}: {
  task: Task;
  project: Project | undefined;
  subtasks: number;
  canReorder: boolean;
  mark: 'before' | 'after' | null;
}) {
  const drag = useDraggable({ id: task.id });
  const drop = useDroppable({ id: task.id });
  return (
    <li
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      {...drag.attributes}
      {...drag.listeners}
      // dnd-kit makes the card a role="button"; describe what dragging does.
      aria-roledescription="Draggable task"
      aria-label={`${task.title}. ${canReorder ? 'Drag above or below another card to reorder, or to another column to change its status.' : 'Drag to another column to change its status.'}`}
      className={cn(
        'relative cursor-grab touch-none active:cursor-grabbing',
        drag.isDragging && 'opacity-40',
      )}
    >
      {mark && (
        <span
          aria-hidden
          className={cn(
            'absolute inset-x-1 h-0.5 rounded-full bg-ink',
            mark === 'before' ? '-top-[5px]' : '-bottom-[5px]',
          )}
        />
      )}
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
  // Waiting on open tasks: dimmed, but still readable, draggable and completable.
  const blocked = task.blockedByCount > 0 && !overlay;
  const selected = useIsTaskSelected(task.id) && !overlay;
  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 rounded-inner border border-border bg-raised p-3.5 transition-[border-color,opacity] duration-160 hover:border-border-strong',
        blocked && 'opacity-65 focus-within:opacity-100 hover:opacity-100',
        overlay && 'rotate-2 border-border-strong shadow-2xl',
        selected && 'border-lilac opacity-100 hover:border-lilac',
      )}
    >
      <div className="flex items-start gap-3">
        {!overlay && <TaskSelectCheckbox task={task} className="mt-0.5" />}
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
        <BlockedLock count={task.blockedByCount} className="mt-0.5" />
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
