import { boolean, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';
import { projects } from './projects';
import { tasks } from './tasks';

export const timeEntries = pgTable(
  'time_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    // Nullable — time can be logged to a project without a specific task.
    taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    description: text('description'), // "what I did"
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    durationMinutes: integer('duration_minutes').notNull(), // explicit so manual + timer entries share shape
    isBillable: boolean('is_billable').default(true).notNull(),
    isPomodoro: boolean('is_pomodoro').default(false).notNull(),
    source: text('source', { enum: ['manual', 'timer', 'pomodoro'] })
      .default('manual')
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('time_entries_user_id_idx').on(t.userId),
    index('time_entries_project_id_idx').on(t.projectId),
    index('time_entries_task_id_idx').on(t.taskId),
    index('time_entries_started_at_idx').on(t.startedAt),
  ],
);

export type TimeEntry = typeof timeEntries.$inferSelect;
export type NewTimeEntry = typeof timeEntries.$inferInsert;
