import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    status: text('status', { enum: ['active', 'archived', 'completed'] })
      .default('active')
      .notNull(),
    color: text('color'),
    budgetMinutes: integer('budget_minutes'), // int4 holds ~4,000 years of minutes; no bigint needed
    // The project's list in Google Tasks (one-way sync). Null until first pushed.
    googleTaskListId: text('google_task_list_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (t) => [index('projects_user_id_idx').on(t.userId), index('projects_status_idx').on(t.status)],
);

export const projectRepos = pgTable(
  'project_repos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    githubRepoId: text('github_repo_id').notNull(),
    fullName: text('full_name').notNull(), // "owner/repo", refreshed on every sync (renames)
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    // Why the last sync failed; null once one works.
    syncError: text('sync_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('project_repos_project_repo_unique').on(t.projectId, t.githubRepoId),
    index('project_repos_project_id_idx').on(t.projectId),
    index('project_repos_github_repo_id_idx').on(t.githubRepoId),
  ],
);

export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type ProjectRepo = typeof projectRepos.$inferSelect;
export type NewProjectRepo = typeof projectRepos.$inferInsert;
