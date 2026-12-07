import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';
import { tasks } from './tasks';

/** What the timeline records; the same list as `TASK_ACTIVITY_KINDS` in @pm/shared. */
export const TASK_ACTIVITY_KINDS = [
  'created',
  'status_changed',
  'priority_changed',
  'due_changed',
  'title_changed',
  'description_changed',
  'project_changed',
  'tags_changed',
  'completed',
  'reopened',
  'dependency_added',
  'dependency_removed',
  'blocked_time',
  'unblocked_time',
] as const;
export type TaskActivityKind = (typeof TASK_ACTIVITY_KINDS)[number];

/**
 * Changes to a task, for its timeline: a product feed, not the audit log.
 * `payload` holds what the sentence needs, snapshotted when it happened
 * (labels, titles, project names), so renamed or deleted things still read
 * right. Goes with the task (cascade). Millisecond timestamps, as comments.
 */
export const taskActivity = pgTable(
  'task_activity',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: TASK_ACTIVITY_KINDS }).notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 }).defaultNow().notNull(),
  },
  (t) => [index('task_activity_task_created_idx').on(t.taskId, t.createdAt)],
);
