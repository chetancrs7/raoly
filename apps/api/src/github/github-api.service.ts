import { BadRequestException, Injectable } from '@nestjs/common';
import { Octokit } from '@octokit/rest';
import type { GithubPullRequestState, GithubRepoSummary } from '@pm/shared';

import { GithubAccountsRepository, type GithubIdentity } from './github-accounts.repository';
import { apiError, githubStatus, notConnected, toHttp } from './github-errors';

const USER_AGENT = 'raoly';
/** A slow GitHub must not hang a request or a sync. */
const TIMEOUT_MS = 15_000;
/** Repos offered for linking: the 300 most recently updated. */
const REPO_PAGES = 3;
/** Commits per sync: up to 300 (first sync covers 90 days; later ones the last half hour or so). */
const COMMIT_PAGES = 3;
/** Pull requests per sync: the 50 most recently updated. */
const PULL_LIMIT = 50;

export interface RepoRef {
  id: string;
  fullName: string;
  owner: string;
  name: string;
}

export interface FetchedCommit {
  sha: string;
  message: string;
  authorName: string | null;
  authorEmail: string | null;
  committedAt: Date;
  htmlUrl: string | null;
  raw: Record<string, unknown>;
}

export interface FetchedPullRequest {
  number: number;
  title: string;
  state: GithubPullRequestState;
  isDraft: boolean;
  authorLogin: string | null;
  authorAvatarUrl: string | null;
  htmlUrl: string;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
  mergedAt: Date | null;
  raw: Record<string, unknown>;
}

const octokit = (token: string) =>
  new Octokit({ auth: token, userAgent: USER_AGENT, request: { timeout: TIMEOUT_MS } });

/**
 * GitHub's REST API through Octokit, with the user's personal access token.
 * Read-only. Calls made for a request turn GitHub's failures into ours
 * (`toHttp`); the sync calls keep GitHub's errors so it can tell a revoked
 * token from a bad minute.
 */
@Injectable()
export class GithubApiService {
  constructor(private readonly accounts: GithubAccountsRepository) {}

  /** An Octokit for this user. 403 if GitHub isn't connected. */
  async client(userId: string): Promise<Octokit> {
    const account = await this.accounts.findByUserId(userId);
    if (!account) throw notConnected();
    return octokit(account.accessToken);
  }

  /** Who the token belongs to. 400 if GitHub refuses it; 429/502 if GitHub can't say. */
  async identify(token: string): Promise<GithubIdentity> {
    try {
      const { data, headers } = await octokit(token).rest.users.getAuthenticated();
      const header = headers['x-oauth-scopes'];
      const scopes = (typeof header === 'string' ? header : '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return {
        githubUserId: String(data.id),
        username: data.login,
        avatarUrl: data.avatar_url || null,
        scopes,
      };
    } catch (err) {
      if (githubStatus(err) === 401) {
        throw new BadRequestException(
          apiError(
            'VALIDATION_ERROR',
            'GitHub didn’t accept that token. Check it was copied whole and hasn’t expired.',
          ),
        );
      }
      throw toHttp(err);
    }
  }

  /** Your repositories (owned, collaborator, organisation), most recently updated first. */
  async listUserRepos(userId: string): Promise<GithubRepoSummary[]> {
    const client = await this.client(userId);
    const all: GithubRepoSummary[] = [];
    try {
      for (let page = 1; page <= REPO_PAGES; page++) {
        const { data } = await client.rest.repos.listForAuthenticatedUser({
          per_page: 100,
          page,
          sort: 'updated',
          direction: 'desc',
          affiliation: 'owner,collaborator,organization_member',
        });
        for (const r of data) {
          all.push({
            id: String(r.id),
            fullName: r.full_name,
            name: r.name,
            owner: r.owner.login,
            description: r.description,
            private: r.private,
            defaultBranch: r.default_branch,
            htmlUrl: r.html_url,
            updatedAt: r.updated_at ?? r.created_at ?? new Date(0).toISOString(),
            pushedAt: r.pushed_at ?? null,
          });
        }
        if (data.length < 100) break;
      }
    } catch (err) {
      throw toHttp(err);
    }
    return all;
  }

  /**
   * A repository by its numeric id (stable across renames and transfers).
   * Null if it doesn't exist or the token can't see it. GitHub's errors
   * otherwise pass through unchanged.
   */
  async repoById(client: Octokit, id: string): Promise<RepoRef | null> {
    try {
      // The id goes into the path as text: some exceed JavaScript's safe integers.
      const res: { data: unknown } = await client.request(`GET /repositories/${id}`);
      const repo = res.data as {
        id: number;
        full_name: string;
        name: string;
        owner: { login: string };
      };
      return {
        id: String(repo.id),
        fullName: repo.full_name,
        owner: repo.owner.login,
        name: repo.name,
      };
    } catch (err) {
      if (githubStatus(err) === 404) return null;
      throw err;
    }
  }

  /** Commits on the default branch since `since`, newest first (300 at most). An empty repo has none. */
  async commitsSince(client: Octokit, repo: RepoRef, since: Date): Promise<FetchedCommit[]> {
    const out: FetchedCommit[] = [];
    try {
      for (let page = 1; page <= COMMIT_PAGES; page++) {
        const { data } = await client.rest.repos.listCommits({
          owner: repo.owner,
          repo: repo.name,
          since: since.toISOString(),
          per_page: 100,
          page,
        });
        for (const c of data) {
          const date = c.commit.author?.date ?? c.commit.committer?.date;
          out.push({
            sha: c.sha,
            message: c.commit.message,
            authorName: c.commit.author?.name ?? null,
            authorEmail: c.commit.author?.email ?? null,
            committedAt: date ? new Date(date) : new Date(),
            htmlUrl: c.html_url || null,
            raw: {
              sha: c.sha,
              author: c.author?.login ?? null,
              committer: c.commit.committer?.date ?? null,
              parents: c.parents.map((p) => p.sha),
            },
          });
        }
        if (data.length < 100) break;
      }
    } catch (err) {
      // GitHub answers 409 "Git Repository is empty" for a repo with no commits.
      if (githubStatus(err) === 409) return [];
      throw err;
    }
    return out;
  }

  /** The most recently updated pull requests, any state. */
  async pullRequests(client: Octokit, repo: RepoRef): Promise<FetchedPullRequest[]> {
    const { data } = await client.rest.pulls.list({
      owner: repo.owner,
      repo: repo.name,
      state: 'all',
      sort: 'updated',
      direction: 'desc',
      per_page: PULL_LIMIT,
    });
    return data.map((pr) => ({
      number: pr.number,
      title: pr.title,
      state: pr.merged_at ? 'merged' : pr.state === 'open' ? 'open' : 'closed',
      isDraft: pr.draft ?? false,
      authorLogin: pr.user?.login ?? null,
      authorAvatarUrl: pr.user?.avatar_url ?? null,
      htmlUrl: pr.html_url,
      createdAt: new Date(pr.created_at),
      updatedAt: new Date(pr.updated_at),
      closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
      mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
      raw: {
        id: pr.id,
        head: pr.head.ref,
        base: pr.base.ref,
        labels: pr.labels.map((l) => l.name),
      },
    }));
  }
}
