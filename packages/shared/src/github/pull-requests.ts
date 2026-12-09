import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';
import { zTaskPriority, zTaskStatus } from '../enums/task';
import { zGithubPullRequestState } from './schemas';

/** A pull request number in a URL. */
export const zPrNumber = z.coerce.number().int().positive().max(10_000_000);

/** open, closed (not merged) or merged; GitHub itself only says open or closed. */
export const zPrState = zGithubPullRequestState;
export type PrState = z.infer<typeof zPrState>;

/** The most commits and files one detail returns; past these the UI links to GitHub. */
export const PR_DETAIL_MAX_COMMITS = 100;
export const PR_DETAIL_MAX_FILES = 300;

export const zPrCommit = z.object({
  sha: z.string(),
  shortSha: z.string(),
  /** The first line of the message. */
  message: z.string(),
  authorLogin: z.string().nullable(),
  authorName: z.string().nullable(),
  authorAvatarUrl: z.url().nullable(),
  committedAt: zIsoDateTime,
});
export type PrCommit = z.infer<typeof zPrCommit>;

export const PR_FILE_STATUSES = [
  'added',
  'removed',
  'modified',
  'renamed',
  'copied',
  'changed',
  'unchanged',
] as const;

export const zPrFile = z.object({
  filename: z.string(),
  status: z.enum(PR_FILE_STATUSES),
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
  /** The old name when renamed; null otherwise. */
  previousFilename: z.string().nullable(),
});
export type PrFile = z.infer<typeof zPrFile>;

export const PR_REVIEW_STATES = [
  'APPROVED',
  'CHANGES_REQUESTED',
  'COMMENTED',
  'PENDING',
  'DISMISSED',
] as const;

/** One reviewer's standing on the pull request (see `reviews` below). */
export const zPrReview = z.object({
  id: z.string(),
  authorLogin: z.string().nullable(),
  authorAvatarUrl: z.url().nullable(),
  state: z.enum(PR_REVIEW_STATES),
  body: z.string().nullable(),
  submittedAt: zIsoDateTime.nullable(),
});
export type PrReview = z.infer<typeof zPrReview>;

/** One of your tasks that mentions the pull request, in any project. */
export const zLinkedTask = z.object({
  id: zId,
  title: z.string(),
  status: zTaskStatus,
  priority: zTaskPriority,
  projectId: zId,
  projectName: z.string(),
});
export type LinkedTask = z.infer<typeof zLinkedTask>;

/**
 * GET /projects/:id/github/repos/:linkId/pulls/:number: a pull request
 * fetched from GitHub when asked (not synced, not cached), plus your tasks
 * that mention it.
 */
export const zPullRequestDetail = z.object({
  number: z.number().int().positive(),
  title: z.string(),
  body: z.string().nullable(),
  state: zPrState,
  isDraft: z.boolean(),
  authorLogin: z.string().nullable(),
  authorAvatarUrl: z.url().nullable(),
  htmlUrl: z.url(),
  repoFullName: z.string(),
  baseRef: z.string(),
  headRef: z.string(),
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
  changedFiles: z.number().int().nonnegative(),
  /** GitHub's own count, which can be more than `commits` holds. */
  commitCount: z.number().int().nonnegative(),
  labels: z.array(
    z.object({
      name: z.string(),
      /** Hex without '#'. */
      color: z.string(),
    }),
  ),
  createdAt: zIsoDateTime,
  updatedAt: zIsoDateTime,
  mergedAt: zIsoDateTime.nullable(),
  closedAt: zIsoDateTime.nullable(),
  /** Oldest first, PR_DETAIL_MAX_COMMITS at most. */
  commits: z.array(zPrCommit),
  /** True when the pull request has more commits than `commits` holds. */
  commitsTruncated: z.boolean(),
  /** PR_DETAIL_MAX_FILES at most. */
  files: z.array(zPrFile),
  /** True when it changes more files than `files` holds. */
  filesTruncated: z.boolean(),
  /**
   * One per reviewer: their latest approval, change request or dismissal,
   * else their latest comment. A comment after an approval doesn't undo it,
   * as on GitHub.
   */
  reviews: z.array(zPrReview),
  reviewSummary: z.object({
    approvals: z.number().int().nonnegative(),
    changesRequested: z.number().int().nonnegative(),
    comments: z.number().int().nonnegative(),
    pending: z.number().int().nonnegative(),
  }),
  /**
   * Tasks whose title or description says `#<number>` or
   * `<owner>/<repo>#<number>`, in any of your projects (20 at most).
   */
  linkedTasks: z.array(zLinkedTask),
});
export type PullRequestDetail = z.infer<typeof zPullRequestDetail>;
