import { index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { projectRepos } from './projects';

export const githubCommits = pgTable(
  'github_commits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    repoId: uuid('repo_id')
      .notNull()
      .references(() => projectRepos.id, { onDelete: 'cascade' }),
    sha: text('sha').notNull(),
    message: text('message').notNull(),
    authorName: text('author_name'),
    authorEmail: text('author_email'),
    committedAt: timestamp('committed_at', { withTimezone: true }).notNull(),
    additions: integer('additions'),
    deletions: integer('deletions'),
    raw: jsonb('raw').$type<Record<string, unknown>>(), // raw GitHub payload for debugging
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('github_commits_repo_id_idx').on(t.repoId),
    index('github_commits_committed_at_idx').on(t.committedAt),
    index('github_commits_sha_idx').on(t.sha),
  ],
);

export type GithubCommit = typeof githubCommits.$inferSelect;
export type NewGithubCommit = typeof githubCommits.$inferInsert;
