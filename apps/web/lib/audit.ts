import type { AuditLogEntry } from '@pm/shared';
import { format, isToday, isValid, isYesterday, parseISO } from 'date-fns';

import { formatDuration } from './time-format';

type Snapshot = Record<string, unknown> | null;

/**
 * Time-entry fields in the order the audit UI lists them, with their labels.
 * `userId` is left out (it is always you); fields not listed here still show,
 * after these, under their raw key.
 */
const FIELDS: readonly (readonly [key: string, label: string])[] = [
  ['description', 'Description'],
  ['projectId', 'Project'],
  ['taskId', 'Task'],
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
const HIDDEN = new Set(['userId']);
/** Changes on every update, so it never says anything about what was edited. */
const BOOKKEEPING = new Set(['updatedAt']);
const DATE_FIELDS = new Set(['startedAt', 'endedAt', 'createdAt', 'updatedAt']);
const SOURCES: Record<string, string> = { manual: 'Manual', timer: 'Timer', pomodoro: 'Pomodoro' };

export const AUDIT_ACTION_LABEL = {
  create: 'Created',
  update: 'Edited',
  delete: 'Deleted',
} as const satisfies Record<AuditLogEntry['action'], string>;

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
  if (key === 'durationMinutes' && typeof value === 'number') return formatDuration(value);
  if (key === 'isBillable' && typeof value === 'boolean') {
    return value ? 'Billable' : 'Non-billable';
  }
  if (key === 'source' && typeof value === 'string') return SOURCES[value] ?? value;
  if (key === 'projectId' && typeof value === 'string') return names.project?.(value) ?? value;
  if (key === 'taskId' && typeof value === 'string') return names.task?.(value) ?? value;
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

/**
 * One line for a row, as in Time.html's audit card:
 * "Reproduce bug: marked Billable", "Client portal: start changed 14:00 → 13:30".
 * The subject is the entry's description, else its project.
 */
export function describeAuditEntry(entry: AuditLogEntry): string {
  const subject = entry.context.description ?? entry.context.projectName ?? 'Time entry';
  const { before, after } = entry;

  if (entry.action === 'create') {
    const d = durationOf(after);
    const pomodoro = after?.source === 'pomodoro' ? ' (pomodoro)' : '';
    return `${subject}: logged ${d ?? 'an entry'}${pomodoro}`;
  }
  if (entry.action === 'delete') {
    const d = durationOf(before);
    return `${subject}: deleted${d ? ` (${d})` : ''}`;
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
  const handled = ['startedAt', 'endedAt', 'durationMinutes', 'isBillable', 'description'];
  const rest = [...changed].filter((k) => !handled.includes(k));
  for (const k of rest) parts.push(`${fieldLabel(k).toLowerCase()} changed`);

  return `${subject}: ${parts.length > 0 ? parts.join(', ') : 'saved with no changes'}`;
}

/** "Today, 16:20", "Yesterday, 19:02", "Mon 23 Nov, 18:44". */
export function formatAuditWhen(iso: string): string {
  const d = parseISO(iso);
  const time = format(d, 'HH:mm');
  if (isToday(d)) return `Today, ${time}`;
  if (isYesterday(d)) return `Yesterday, ${time}`;
  return `${format(d, 'EEE d MMM')}, ${time}`;
}
