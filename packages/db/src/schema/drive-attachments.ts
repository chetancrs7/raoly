import { bigint, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { projects } from './projects';
import { tasks } from './tasks';

/**
 * Drive files linked to projects and tasks. The file stays in Drive; a row
 * holds its id plus a snapshot of its metadata (taken when attached), so the
 * UI renders without calling Drive. Two tables rather than one polymorphic
 * one: each has a real foreign key, so deleting a project or task removes
 * its links. A file can be attached once per project/task. `columns()` makes
 * fresh builders for each table (builders shouldn't be shared).
 */
const columns = () => ({
  id: uuid('id').primaryKey().defaultRandom(),
  driveFileId: text('drive_file_id').notNull(),
  name: text('name').notNull(),
  mimeType: text('mime_type').notNull(),
  iconLink: text('icon_link'),
  webViewLink: text('web_view_link'),
  thumbnailLink: text('thumbnail_link'),
  sizeBytes: bigint('size_bytes', { mode: 'number' }),
  modifiedTime: timestamp('modified_time', { withTimezone: true }),
  addedAt: timestamp('added_at', { withTimezone: true }).defaultNow().notNull(),
});

export const projectFiles = pgTable(
  'project_files',
  {
    ...columns(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
  },
  (t) => [
    uniqueIndex('project_files_unique').on(t.projectId, t.driveFileId),
    index('project_files_project_added_idx').on(t.projectId, t.addedAt),
  ],
);

export const taskFiles = pgTable(
  'task_files',
  {
    ...columns(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
  },
  (t) => [
    uniqueIndex('task_files_unique').on(t.taskId, t.driveFileId),
    index('task_files_task_added_idx').on(t.taskId, t.addedAt),
  ],
);

export type ProjectFileRow = typeof projectFiles.$inferSelect;
export type TaskFileRow = typeof taskFiles.$inferSelect;
