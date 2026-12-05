import { sql } from 'drizzle-orm';
import { check, index, pgTable, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { tasks } from './tasks';

/**
 * "Blocked by": `taskId` depends on `dependsOnTaskId`, so `taskId` is the
 * blocked task and `dependsOnTaskId` the blocker. Both tasks are in the same
 * project (checked by the API).
 *
 * Deleting either task removes the row (cascade on both sides): a deleted
 * blocker blocks nothing, and a deleted task has nothing to wait for.
 *
 * Self-loops are refused by a CHECK constraint. Longer cycles span several
 * rows, which a CHECK can't see, so the API refuses them with a graph walk
 * before inserting.
 */
export const taskDependencies = pgTable(
  'task_dependencies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    dependsOnTaskId: uuid('depends_on_task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    // Also serves lookups by taskId (its leading column).
    uniqueIndex('task_dependencies_unique').on(t.taskId, t.dependsOnTaskId),
    index('task_dependencies_depends_on_idx').on(t.dependsOnTaskId),
    check('task_dependencies_no_self_loop', sql`${t.taskId} <> ${t.dependsOnTaskId}`),
  ],
);

export type TaskDependency = typeof taskDependencies.$inferSelect;
