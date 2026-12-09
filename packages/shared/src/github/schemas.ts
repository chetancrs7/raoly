import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';

/**
 * GitHub, read-only, through a personal access token (PAT) each user pastes
 * in Settings → Integrations. Repos are linked to projects; commits and pull
 * requests are synced every 30 minutes and shown on the project's GitHub tab
 * and on /github.
 */

/** The token's link to GitHub. `scopes` are a classic token's (fine-grained tokens report none). */
export const zGithubConnectionStatus = z.object({
  connected: z.boolean(),
  username: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  scopes: z.array(z.string()),
  connectedAt: zIsoDateTime.nullable(),
});
export type GithubConnectionStatus = z.infer<typeof zGithubConnectionStatus>;

export const zGithubConnectInput = z.object({
  token: z
    .string()
    .trim()
    .min(20, 'That doesn’t look like a GitHub token')
    .max(255)
    .regex(/^[A-Za-z0-9_]+$/, 'That doesn’t look like a GitHub token'),
});
export type GithubConnectInput = z.infer<typeof zGithubConnectInput>;

/** GitHub's numeric ids, as strings: some exceed JavaScript's safe integers. */
export const zGithubRepoId = z.string().regex(/^\d{1,20}$/, 'Not a GitHub repository id');

export const zGithubRepoSummary = z.object({
  id: zGithubRepoId,
  /** "owner/repo" */
  fullName: z.string(),
  name: z.string(),
  owner: z.string(),
  description: z.string().nullable(),
  private: z.boolean(),
  defaultBranch: z.string(),
  htmlUrl: z.string(),
  updatedAt: zIsoDateTime,
  pushedAt: zIsoDateTime.nullable(),
});
export type GithubRepoSummary = z.infer<typeof zGithubRepoSummary>;

export const zGithubReposResponse = z.object({
  /** Your 300 most recently updated repositories (owned, collaborator, organisation). */
  repos: z.array(zGithubRepoSummary),
});
export type GithubReposResponse = z.infer<typeof zGithubReposResponse>;

export const zGithubLinkRepoInput = z.object({
  githubRepoId: zGithubRepoId,
});
export type GithubLinkRepoInput = z.infer<typeof zGithubLinkRepoInput>;

export const zLinkedRepo = z.object({
  /** The link's id (project_repos.id). */
  id: zId,
  githubRepoId: z.string(),
  fullName: z.string(),
  lastSyncedAt: zIsoDateTime.nullable(),
  /** Why the last sync failed (cleared by the next one that works). */
  syncError: z.string().nullable(),
  linkedAt: zIsoDateTime,
});
export type LinkedRepo = z.infer<typeof zLinkedRepo>;

export const zLinkedRepoList = z.array(zLinkedRepo);
export type LinkedRepoList = z.infer<typeof zLinkedRepoList>;

export const zGithubCommit = z.object({
  sha: z.string(),
  message: z.string(),
  authorName: z.string().nullable(),
  authorEmail: z.string().nullable(),
  committedAt: zIsoDateTime,
  htmlUrl: z.string().nullable(),
  repoFullName: z.string(),
});
export type GithubCommit = z.infer<typeof zGithubCommit>;

export const zGithubPullRequestState = z.enum(['open', 'closed', 'merged']);
export type GithubPullRequestState = z.infer<typeof zGithubPullRequestState>;

export const zGithubPullRequest = z.object({
  number: z.number().int().positive(),
  title: z.string(),
  state: zGithubPullRequestState,
  isDraft: z.boolean(),
  authorLogin: z.string().nullable(),
  authorAvatarUrl: z.string().nullable(),
  htmlUrl: z.string(),
  createdAt: zIsoDateTime,
  updatedAt: zIsoDateTime,
  mergedAt: zIsoDateTime.nullable(),
  repoFullName: z.string(),
  /** The repo link it came from (project_repos.id), for its detail. */
  repoId: zId,
});
export type GithubPullRequest = z.infer<typeof zGithubPullRequest>;

/** Commits per day, in your time zone. */
export const zGithubHeatmapDay = z.object({
  /** YYYY-MM-DD */
  date: z.string(),
  count: z.number().int().nonnegative(),
});
export type GithubHeatmapDay = z.infer<typeof zGithubHeatmapDay>;

/** A project's GitHub tab. */
export const zProjectGithubView = z.object({
  linkedRepos: z.array(zLinkedRepo),
  /** The 30 latest, last 90 days. */
  commits: z.array(zGithubCommit),
  /** The 10 most recently updated. */
  pullRequests: z.array(zGithubPullRequest),
  stats: z.object({
    commitsLast90d: z.number().int().nonnegative(),
    activeDaysLast90d: z.number().int().nonnegative(),
    openPullRequests: z.number().int().nonnegative(),
    /** Days with commits only, oldest first. */
    heatmap: z.array(zGithubHeatmapDay),
  }),
  lastSyncedAt: zIsoDateTime.nullable(),
});
export type ProjectGithubView = z.infer<typeof zProjectGithubView>;

/** A linked repo on /github, with its project. */
export const zGithubOverviewRepo = zLinkedRepo.extend({
  projectId: zId,
  projectName: z.string(),
  projectColor: z.string().nullable(),
  commitsLast7d: z.number().int().nonnegative(),
  openPullRequests: z.number().int().nonnegative(),
});
export type GithubOverviewRepo = z.infer<typeof zGithubOverviewRepo>;

export const zGithubActivityItem = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('commit'), at: zIsoDateTime, commit: zGithubCommit }),
  z.object({ kind: z.literal('pull_request'), at: zIsoDateTime, pullRequest: zGithubPullRequest }),
]);
export type GithubActivityItem = z.infer<typeof zGithubActivityItem>;

/** /github: every linked repo, weekly commits per project, recent activity. */
export const zGithubOverview = z.object({
  repos: z.array(zGithubOverviewRepo),
  /** Monday of each of the last 16 weeks (your zone), oldest first. */
  weeks: z.array(z.string()),
  /** One row per project with linked repos: commits in each week. */
  grid: z.array(
    z.object({
      projectId: zId,
      projectName: z.string(),
      projectColor: z.string().nullable(),
      counts: z.array(z.number().int().nonnegative()),
    }),
  ),
  /** Commits and pull request updates, newest first (40 at most). */
  activity: z.array(zGithubActivityItem),
  lastSyncedAt: zIsoDateTime.nullable(),
});
export type GithubOverview = z.infer<typeof zGithubOverview>;

/** How often everything is synced. */
export const GITHUB_SYNC_LABEL = 'every 30 min';

/** Where to make a token, with the scopes ticked. */
export const GITHUB_NEW_TOKEN_URL =
  'https://github.com/settings/tokens/new?scopes=repo,read:user&description=Raoly';
