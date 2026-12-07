import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';
import { tasks } from './tasks';

/**
 * Notes you write on a task, shown in its timeline with the activity.
 * Deleting one removes it (no soft delete); deleting the task removes them.
 * Timestamps are kept to the millisecond so a timeline cursor (an ISO time
 * plus an id) matches rows exactly.
 */
export const taskComments = pgTable(
  'task_comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, precision: 3 }).defaultNow().notNull(),
  },
  (t) => [
    index('task_comments_task_created_idx').on(t.taskId, t.createdAt),
    index('task_comments_user_idx').on(t.userId),
  ],
);
