import type { AuditLogEntry } from '@pm/shared';
import { format, isToday, isValid, isYesterday, parseISO } from 'date-fns';

import { PRIORITY_LABEL, STATUS_LABEL } from './tasks';
import { formatDuration } from './time-format';

type Snapshot = Record<string, unknown> | null;

/**
 * Fields of every audited entity (time entry, task, project, dependency,
 * time block) in the order the audit UI lists them, with their labels.
 * `userId` and sync ids are left out; fields not listed here still show,
 * after these, under their raw key.
 */
const FIELDS: readonly (readonly [key: string, label: string])[] = [
  ['title', 'Title'],
  ['name', 'Name'],
  ['description', 'Description'],
  ['status', 'Status'],
  ['priority', 'Priority'],
  ['projectId', 'Project'],
  ['taskId', 'Task'],
  ['taskTitle', 'Task'],
  ['parentTaskId', 'Parent task'],
  ['dependsOnTaskId', 'Blocked by'],
  ['dependsOnTitle', 'Blocked by'],
  ['dueDate', 'Due'],
  ['estimateMinutes', 'Estimate'],
  ['tags', 'Tags'],
  ['color', 'Colour'],
  ['budgetMinutes', 'Budget'],
  ['startAt', 'Start'],
  ['timeBlockStartsAt', 'Time block start'],
  ['timeBlockEndsAt', 'Time block end'],
  ['endAt', 'End'],
  ['completedAt', 'Completed'],
  ['archivedAt', 'Archived'],
  ['isRecurring', 'Recurring'],
  ['recurrenceRule', 'Repeats'],
  ['startedAt', 'Start'],
  ['endedAt', 'End'],
  ['durationMinutes', 'Duration'],
  ['isBillable', 'Billable'],
  ['source', 'Source'],
  ['isPomodoro', 'Pomodoro'],
  ['id', 'Entry ID'],
  ['createdAt', 'Created'],
  ['updatedAt', 'Last updated'],
];
const LABEL = new Map(FIELDS);
const ORDER = new Map(FIELDS.map(([key], i) => [key, i]));
const HIDDEN = new Set([
  'userId',
  'googleTaskId',
  'googleTaskListId',
  'googleCalendarEventId',
  'blockedByCount',
]);
/** Change on every update or on any reorder, so they say nothing about what was edited. */
const BOOKKEEPING = new Set(['updatedAt', 'position']);
const DATE_FIELDS = new Set([
  'startedAt',
  'endedAt',
  'startAt',
  'endAt',
  'timeBlockStartsAt',
  'timeBlockEndsAt',
  'completedAt',
  'archivedAt',
  'createdAt',
  'updatedAt',
]);
const MINUTE_FIELDS = new Set(['durationMinutes', 'estimateMinutes', 'budgetMinutes']);
const SOURCES: Record<string, string> = { manual: 'Manual', timer: 'Timer', pomodoro: 'Pomodoro' };

export const AUDIT_ACTION_LABEL = {
  create: 'Created',
  update: 'Edited',
  delete: 'Deleted',
  block: 'Blocked',
  unblock: 'Unblocked',
} as const satisfies Record<AuditLogEntry['action'], string>;

/** The entity filter's options. */
export const AUDIT_ENTITY_LABEL = {
  time_entry: 'Time entries',
  task: 'Tasks',
  task_dependency: 'Dependencies',
  project: 'Projects',
} as const satisfies Record<AuditLogEntry['entity'], string>;

/** "an entry" / "a task": what the expanded row calls the thing. */
export const AUDIT_ENTITY_NOUN = {
  time_entry: 'entry',
  task: 'task',
  task_dependency: 'dependency',
  project: 'project',
} as const satisfies Record<AuditLogEntry['entity'], string>;

export function fieldLabel(key: string): string {
  return LABEL.get(key) ?? key;
}

/** Names for ids in a snapshot, where the page knows them. */
export interface AuditNames {
  project?: (id: string) => string | undefined;
  task?: (id: string) => string | undefined;
}

/** One snapshot value, readable: local dates, "1h 30m", "Billable", names for ids. */
export function formatFieldValue(key: string, value: unknown, names: AuditNames = {}): string {
  if (value === null || value === undefined || value === '') return '—';
  if (DATE_FIELDS.has(key) && typeof value === 'string') {
    const d = parseISO(value);
    return isValid(d) ? format(d, 'EEE d MMM yyyy, HH:mm') : value;
  }
  if (MINUTE_FIELDS.has(key) && typeof value === 'number') return formatDuration(value);
  if (key === 'status' && typeof value === 'string') return statusLabel(value);
  if (key === 'priority' && typeof value === 'string') return priorityLabel(value);
  if (key === 'tags' && Array.isArray(value)) return value.length > 0 ? value.join(', ') : '—';
  if (key === 'isBillable' && typeof value === 'boolean') {
    return value ? 'Billable' : 'Non-billable';
  }
  if (key === 'source' && typeof value === 'string') return SOURCES[value] ?? value;
  if (key === 'projectId' && typeof value === 'string') return names.project?.(value) ?? value;
  if (
    (key === 'taskId' || key === 'parentTaskId' || key === 'dependsOnTaskId') &&
    typeof value === 'string'
  ) {
    return names.task?.(value) ?? value;
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return JSON.stringify(value);
}

function byFieldOrder(a: string, b: string): number {
  const oa = ORDER.get(a) ?? Number.MAX_SAFE_INTEGER;
  const ob = ORDER.get(b) ?? Number.MAX_SAFE_INTEGER;
  return oa - ob || a.localeCompare(b);
}

/** Every field of a snapshot (create, delete), in display order. */
export function snapshotFields(snapshot: Snapshot): string[] {
  return Object.keys(snapshot ?? {})
    .filter((k) => !HIDDEN.has(k))
    .sort(byFieldOrder);
}

/**
 * The fields an update changed, in display order. Values are compared as
 * JSON, so arrays and objects compare by content. `updatedAt` is left out:
 * it changes on every update.
 */
export function changedFields(before: Snapshot, after: Snapshot): string[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  return [...keys]
    .filter((k) => !HIDDEN.has(k) && !BOOKKEEPING.has(k))
    .filter((k) => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]))
    .sort(byFieldOrder);
}

/** "14:00", or "Mon 23 Nov 14:00" when the other time is on another day. */
function clockPair(before: unknown, after: unknown): string {
  if (typeof before !== 'string' || typeof after !== 'string') return '';
  const b = parseISO(before);
  const a = parseISO(after);
  if (!isValid(b) || !isValid(a)) return '';
  const sameDay = format(b, 'yyyy-MM-dd') === format(a, 'yyyy-MM-dd');
  const f = sameDay ? 'HH:mm' : 'EEE d MMM HH:mm';
  return `${format(b, f)} → ${format(a, f)}`;
}

function durationOf(snapshot: Snapshot): string | null {
  const d = snapshot?.durationMinutes;
  return typeof d === 'number' ? formatDuration(d) : null;
}

function statusLabel(v: string): string {
  return (STATUS_LABEL as Record<string, string | undefined>)[v] ?? v;
}
function priorityLabel(v: string): string {
  return (PRIORITY_LABEL as Record<string, string | undefined>)[v] ?? v;
}

/**
 * One line for a row, as in Time.html's audit card:
 * "Reproduce bug: marked Billable", "Fix mobile nav: marked Done",
 * "Fix mobile nav: blocked by Draft docs". The subject is the row's
 * stored label (a task's title, a project's name, an entry's description).
 */
export function describeAuditEntry(entry: AuditLogEntry): string {
  const subject = entry.context.primaryLabel;
  switch (entry.entity) {
    case 'time_entry':
      return `${subject}: ${describeTimeEntry(entry)}`;
    case 'task':
      return `${subject}: ${describeTask(entry)}`;
    case 'project':
      return `${subject}: ${describeProject(entry)}`;
    case 'task_dependency':
      return `${subject}: ${entry.context.secondaryLabel ?? (entry.action === 'delete' ? 'dependency removed' : 'dependency added')}`;
  }
}

/** The changes no entity-specific wording covers: "colour changed". */
function otherChanges(changed: Set<string>, handled: readonly string[]): string[] {
  return [...changed]
    .filter((k) => !handled.includes(k))
    .map((k) => `${fieldLabel(k).toLowerCase()} changed`);
}

function joinChanges(parts: string[]): string {
  return parts.length > 0 ? parts.join(', ') : 'saved with no changes';
}

/** "Mon 7 Dec, 14:00–15:00". */
function blockRange(snapshot: Snapshot): string {
  const s = typeof snapshot?.startAt === 'string' ? parseISO(snapshot.startAt) : null;
  const e = typeof snapshot?.endAt === 'string' ? parseISO(snapshot.endAt) : null;
  if (!s || !e || !isValid(s) || !isValid(e)) return '';
  return `${format(s, 'EEE d MMM, HH:mm')}–${format(e, 'HH:mm')}`;
}

function describeTask(entry: AuditLogEntry): string {
  const { before, after } = entry;
  switch (entry.action) {
    case 'create':
      return 'created';
    case 'delete':
      return 'deleted';
    case 'block': {
      const range = blockRange(after);
      if (before?.startAt) return `time block moved${range ? ` to ${range}` : ''}`;
      return `time blocked${range ? ` ${range}` : ''}`;
    }
    case 'unblock':
      return 'time block removed';
    case 'update':
      break;
  }
  const changed = new Set(changedFields(before, after));
  const parts: string[] = [];
  if (changed.has('status') && typeof after?.status === 'string') {
    parts.push(`marked ${statusLabel(after.status)}`);
  }
  if (changed.has('title')) parts.push('renamed');
  if (changed.has('priority') && typeof after?.priority === 'string') {
    parts.push(`priority ${priorityLabel(after.priority)}`);
  }
  if (changed.has('projectId')) {
    // The row's label is the project the task is in after the change.
    parts.push(`moved to ${entry.context.secondaryLabel ?? 'another project'}`);
  }
  // completedAt follows the status.
  const handled = ['status', 'title', 'priority', 'projectId', 'completedAt'];
  parts.push(...otherChanges(changed, handled));
  return joinChanges(parts);
}

function describeProject(entry: AuditLogEntry): string {
  const { before, after } = entry;
  if (entry.action === 'create') return 'created';
  if (entry.action === 'delete') return 'deleted';
  const changed = new Set(changedFields(before, after));
  const parts: string[] = [];
  if (changed.has('status')) {
    if (after?.status === 'archived') parts.push('archived');
    else if (before?.status === 'archived') parts.push('restored');
    else if (typeof after?.status === 'string') parts.push(`status ${after.status}`);
  }
  if (changed.has('name') && typeof before?.name === 'string') {
    parts.push(`renamed from ${before.name}`);
  }
  // archivedAt follows the status.
  parts.push(...otherChanges(changed, ['status', 'name', 'archivedAt']));
  return joinChanges(parts);
}

function describeTimeEntry(entry: AuditLogEntry): string {
  const { before, after } = entry;

  if (entry.action === 'create') {
    const d = durationOf(after);
    const pomodoro = after?.source === 'pomodoro' ? ' (pomodoro)' : '';
    return `logged ${d ?? 'an entry'}${pomodoro}`;
  }
  if (entry.action === 'delete') {
    const d = durationOf(before);
    return `deleted${d ? ` (${d})` : ''}`;
  }

  const changed = new Set(changedFields(before, after));
  const parts: string[] = [];
  const durationChanged = changed.has('durationMinutes');
  if (changed.has('startedAt')) {
    // Same length, new start: the whole entry moved.
    const verb = durationChanged ? 'start changed' : 'moved';
    parts.push(`${verb} ${clockPair(before?.startedAt, after?.startedAt)}`.trim());
  }
  if (durationChanged)
    parts.push(`duration ${durationOf(before) ?? '—'} → ${durationOf(after) ?? '—'}`);
  // The end follows the start or the duration; say so only when neither changed.
  if (changed.has('endedAt') && !changed.has('startedAt') && !durationChanged) {
    parts.push(`end changed ${clockPair(before?.endedAt, after?.endedAt)}`.trim());
  }
  if (changed.has('isBillable')) {
    parts.push(after?.isBillable === true ? 'marked Billable' : 'marked Non-billable');
  }
  if (changed.has('description')) {
    const had = typeof before?.description === 'string' && before.description !== '';
    const has = typeof after?.description === 'string' && after.description !== '';
    parts.push(
      had && has ? 'description edited' : has ? 'description added' : 'description removed',
    );
  }
  parts.push(
    ...otherChanges(changed, [
      'startedAt',
      'endedAt',
      'durationMinutes',
      'isBillable',
      'description',
    ]),
  );
  return joinChanges(parts);
}

/** "Today, 16:20", "Yesterday, 19:02", "Mon 23 Nov, 18:44". */
export function formatAuditWhen(iso: string): string {
  const d = parseISO(iso);
  const time = format(d, 'HH:mm');
  if (isToday(d)) return `Today, ${time}`;
  if (isYesterday(d)) return `Yesterday, ${time}`;
  return `${format(d, 'EEE d MMM')}, ${time}`;
}
