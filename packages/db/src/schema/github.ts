import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { projectRepos } from './projects';

/**
 * A user's GitHub personal access token (one per user) and who it belongs
 * to. Stored as plain text, like Google's tokens (see google.ts): encryption
 * at rest is later hardening. Disconnecting deletes the row; the token itself
 * is the user's to revoke at github.com.
 */
export const githubAccounts = pgTable(
  'github_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    githubUserId: text('github_user_id').notNull(),
    username: text('username').notNull(),
    avatarUrl: text('avatar_url'),
    accessToken: text('access_token').notNull(),
    scopes: text('scopes').array().notNull().default([]),
    connectedAt: timestamp('connected_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('github_accounts_user_id_unique').on(t.userId)],
);

/** Commits of a linked repo, synced from GitHub. Unique per (link, sha): syncing again is a no-op. */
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
    htmlUrl: text('html_url'),
    raw: jsonb('raw').$type<Record<string, unknown>>(), // GitHub's payload, trimmed
    syncedAt: timestamp('synced_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('github_commits_repo_sha_unique').on(t.repoId, t.sha),
    index('github_commits_repo_id_idx').on(t.repoId),
    index('github_commits_committed_at_idx').on(t.committedAt),
    index('github_commits_sha_idx').on(t.sha),
  ],
);

/** Pull requests of a linked repo, kept current on every sync. Unique per (link, number). */
export const githubPullRequests = pgTable(
  'github_pull_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    repoId: uuid('repo_id')
      .notNull()
      .references(() => projectRepos.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    title: text('title').notNull(),
    state: text('state', { enum: ['open', 'closed', 'merged'] }).notNull(),
    isDraft: boolean('is_draft').notNull().default(false),
    authorLogin: text('author_login'),
    authorAvatarUrl: text('author_avatar_url'),
    htmlUrl: text('html_url').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    mergedAt: timestamp('merged_at', { withTimezone: true }),
    syncedAt: timestamp('synced_at', { withTimezone: true }).defaultNow().notNull(),
    raw: jsonb('raw').$type<Record<string, unknown>>(),
  },
  (t) => [
    uniqueIndex('github_prs_repo_number_unique').on(t.repoId, t.number),
    index('github_prs_repo_id_idx').on(t.repoId),
    index('github_prs_state_idx').on(t.state),
  ],
);

export type GithubAccount = typeof githubAccounts.$inferSelect;
export type GithubCommit = typeof githubCommits.$inferSelect;
export type NewGithubCommit = typeof githubCommits.$inferInsert;
export type GithubPullRequestRow = typeof githubPullRequests.$inferSelect;
