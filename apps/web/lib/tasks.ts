import type { ListTasksParams } from '@pm/api-client';
import {
  type Task,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskPriority,
  type TaskStatus,
} from '@pm/shared';
import {
  differenceInCalendarDays,
  endOfDay,
  endOfWeek,
  format,
  parseISO,
  startOfDay,
} from 'date-fns';

/** Statuses that count as finished: hidden from open views, never overdue. */
export const CLOSED_STATUSES: readonly TaskStatus[] = ['done', 'cancelled'];
export const isClosed = (task: Pick<Task, 'status'>) => CLOSED_STATUSES.includes(task.status);

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  blocked: 'Blocked',
  done: 'Done',
  cancelled: 'Cancelled',
};

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

/** Chip colours from docs/design (Foundations: signals; TaskDetail: status). */
export const STATUS_CHIP = {
  todo: 'default',
  in_progress: 'butter',
  blocked: 'coral',
  done: 'mint',
  cancelled: 'outline',
} as const satisfies Record<TaskStatus, string>;

export const PRIORITY_CHIP = {
  low: 'sky',
  medium: 'butter',
  high: 'orange',
  urgent: 'coral',
} as const satisfies Record<TaskPriority, string>;

export const isTaskStatus = (v: unknown): v is TaskStatus =>
  (TASK_STATUSES as readonly unknown[]).includes(v);
export const isTaskPriority = (v: unknown): v is TaskPriority =>
  (TASK_PRIORITIES as readonly unknown[]).includes(v);

export type DueTone = 'overdue' | 'today' | 'upcoming';

/**
 * "Yesterday" / "Today" / "Tomorrow" / "Mon, 30 Nov" (Tasks.html), plus the
 * tone the due pill is drawn in. A closed task is never overdue.
 */
export function formatDue(
  dueAt: string | null,
  status: TaskStatus,
  now = new Date(),
): { label: string; tone: DueTone } | null {
  if (!dueAt) return null;
  const date = parseISO(dueAt);
  const days = differenceInCalendarDays(date, now);
  const overdue = !CLOSED_STATUSES.includes(status) && date.getTime() < now.getTime();
  const tone: DueTone = overdue ? 'overdue' : days === 0 ? 'today' : 'upcoming';

  if (days === 0) return { label: 'Today', tone };
  if (days === -1) return { label: 'Yesterday', tone };
  if (days === 1) return { label: 'Tomorrow', tone };
  return { label: format(date, 'EEE, d MMM'), tone };
}

/** A picked calendar day → the end of that day, so "due today" isn't overdue until midnight. */
export function dueAtEndOfDay(day: Date): string {
  return endOfDay(day).toISOString();
}

/** Minutes → "45m", "2h", "1h 30m". */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${String(m)}m`;
  return m === 0 ? `${String(h)}h` : `${String(h)}h ${String(m)}m`;
}

/* ----- The /tasks "when" filter (Tasks.html pills) ----- */

export const WHEN_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'nodue', label: 'No due date' },
  { value: 'completed', label: 'Completed' },
] as const;
export type WhenFilter = (typeof WHEN_FILTERS)[number]['value'];

export function parseWhen(v: string | null | undefined): WhenFilter {
  return WHEN_FILTERS.some((f) => f.value === v) ? (v as WhenFilter) : 'all';
}

export interface TaskFilters {
  when: WhenFilter;
  projectId?: string;
  priority?: TaskPriority;
  search?: string;
}

/**
 * Translate the page filters into API params. Every view but Completed shows
 * open tasks only; the API has no "open" filter (status is a single value), so
 * `openOnly` tells the caller to drop done/cancelled rows itself. Dates come
 * from the browser clock, so "today" is the viewer's day.
 */
export function toListParams(
  f: TaskFilters,
  now = new Date(),
): { params: ListTasksParams; openOnly: boolean } {
  const params: ListTasksParams = {
    projectId: f.projectId,
    priority: f.priority,
    search: f.search,
    pageSize: 100,
  };
  const dayStart = startOfDay(now);
  const dayEnd = endOfDay(now);
  switch (f.when) {
    case 'completed':
      return { params: { ...params, status: 'done' }, openOnly: false };
    case 'overdue':
      return { params: { ...params, overdueOnly: true }, openOnly: false };
    case 'today':
      // The API compares strictly: dueAt > dueAfter and dueAt < dueBefore.
      return {
        params: {
          ...params,
          dueAfter: new Date(dayStart.getTime() - 1).toISOString(),
          dueBefore: new Date(dayEnd.getTime() + 1).toISOString(),
        },
        openOnly: true,
      };
    case 'week':
      // Today through Sunday (weeks start on Monday).
      return {
        params: {
          ...params,
          dueAfter: new Date(dayStart.getTime() - 1).toISOString(),
          dueBefore: new Date(endOfWeek(now, { weekStartsOn: 1 }).getTime() + 1).toISOString(),
        },
        openOnly: true,
      };
    case 'nodue':
      return { params: { ...params, noDueDate: true }, openOnly: true };
    case 'upcoming':
      return { params: { ...params, dueAfter: dayEnd.toISOString() }, openOnly: true };
    case 'all':
      return { params, openOnly: true };
  }
}

/**
 * Nest subtasks under their parents (two levels at most). A subtask whose
 * parent isn't in the list (filtered out) is shown at the top level.
 */
export function nestTasks(tasks: Task[]): { task: Task; subtasks: Task[] }[] {
  const ids = new Set(tasks.map((t) => t.id));
  const children = new Map<string, Task[]>();
  for (const t of tasks) {
    if (t.parentTaskId && ids.has(t.parentTaskId)) {
      const list = children.get(t.parentTaskId) ?? [];
      list.push(t);
      children.set(t.parentTaskId, list);
    }
  }
  return tasks
    .filter((t) => !t.parentTaskId || !ids.has(t.parentTaskId))
    .map((task) => ({ task, subtasks: children.get(task.id) ?? [] }));
}
