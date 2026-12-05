import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { vector } from '../vector';
import { user } from './auth';
import { projects } from './projects';

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // Self-reference for subtasks. The explicit AnyPgColumn return type breaks
    // the circular type inference without resorting to `any`.
    parentTaskId: uuid('parent_task_id').references((): AnyPgColumn => tasks.id, {
      onDelete: 'cascade',
    }),
    title: text('title').notNull(),
    description: text('description'),
    status: text('status', { enum: ['todo', 'in_progress', 'blocked', 'done', 'cancelled'] })
      .default('todo')
      .notNull(),
    priority: text('priority', { enum: ['low', 'medium', 'high', 'urgent'] })
      .default('medium')
      .notNull(),
    estimatedMinutes: integer('estimated_minutes'),
    dueAt: timestamp('due_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    isRecurring: boolean('is_recurring').default(false).notNull(),
    recurrenceRule: text('recurrence_rule'), // RFC 5545 later — text is enough for v1
    tags: text('tags').array(), // Postgres text[]; add a GIN index only if tag filtering gets hot
    // Manual order within (project, status), set by dragging on the board.
    // 0 = not manually ordered: such tasks fall back to priority, then due date.
    position: integer('position').notNull().default(0),
    googleTaskId: text('google_task_id'), // filled when pushed to Google Tasks
    // The task's time block: an event on the primary Google Calendar (one per task).
    googleCalendarEventId: text('google_calendar_event_id'),
    timeBlockStartsAt: timestamp('time_block_starts_at', { withTimezone: true }),
    timeBlockEndsAt: timestamp('time_block_ends_at', { withTimezone: true }),
    // Nullable — reserved for pgvector kNN time estimation (later AI phase). No index yet.
    descriptionEmbedding: vector('description_embedding', { dimensions: 1536 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('tasks_project_id_idx').on(t.projectId),
    index('tasks_user_id_idx').on(t.userId),
    index('tasks_status_idx').on(t.status),
    index('tasks_parent_task_id_idx').on(t.parentTaskId),
    index('tasks_due_at_idx').on(t.dueAt),
    index('tasks_position_idx').on(t.projectId, t.status, t.position),
  ],
);

export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
