import type { TaskActivityKind, TaskPriority, TaskStatus } from '@pm/shared';

export interface ActivityChange {
  kind: TaskActivityKind;
  payload?: Record<string, unknown>;
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  blocked: 'Blocked',
  done: 'Done',
  cancelled: 'Cancelled',
};

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

/**
 * A status move: to done is "completed", from done back to an open status
 * is "reopened", anything else (including to and from cancelled) is a plain
 * status change with both labels.
 */
export function statusChange(from: TaskStatus, to: TaskStatus): ActivityChange | null {
  if (from === to) return null;
  if (to === 'done') return { kind: 'completed' };
  if (from === 'done' && to !== 'cancelled') return { kind: 'reopened' };
  return {
    kind: 'status_changed',
    payload: { from, to, fromLabel: STATUS_LABEL[from], toLabel: STATUS_LABEL[to] },
  };
}

export function priorityChange(from: TaskPriority, to: TaskPriority): ActivityChange | null {
  if (from === to) return null;
  return {
    kind: 'priority_changed',
    payload: { from, to, fromLabel: PRIORITY_LABEL[from], toLabel: PRIORITY_LABEL[to] },
  };
}

export function tagsChange(from: string[] | null, to: string[] | null): ActivityChange | null {
  const a = from ?? [];
  const b = to ?? [];
  const added = b.filter((t) => !a.includes(t));
  const removed = a.filter((t) => !b.includes(t));
  if (added.length === 0 && removed.length === 0) return null;
  return { kind: 'tags_changed', payload: { from: a, to: b, added, removed } };
}

interface Diffable {
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueAt: string | null;
  tags: string[] | null;
}

/** What an edit changed, compared value to value (not what was sent). */
export function diffTask(before: Diffable, after: Diffable): ActivityChange[] {
  const out: (ActivityChange | null)[] = [
    before.title !== after.title
      ? { kind: 'title_changed', payload: { from: before.title, to: after.title } }
      : null,
    (before.description ?? '') !== (after.description ?? '')
      ? { kind: 'description_changed' }
      : null,
    statusChange(before.status, after.status),
    priorityChange(before.priority, after.priority),
    sameInstant(before.dueAt, after.dueAt)
      ? null
      : { kind: 'due_changed', payload: { from: before.dueAt, to: after.dueAt } },
    tagsChange(before.tags, after.tags),
  ];
  return out.filter((c) => c !== null);
}

function sameInstant(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  return new Date(a).getTime() === new Date(b).getTime();
}
