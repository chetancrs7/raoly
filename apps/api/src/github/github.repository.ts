import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  db,
  desc,
  eq,
  githubAccounts,
  githubCommits,
  githubPullRequests,
  gte,
  inArray,
  type ProjectRepo,
  projectRepos,
  projects,
  sql,
} from '@pm/db';
import type {
  GithubActivityItem,
  GithubCommit,
  GithubOverview,
  GithubPullRequest,
  LinkedRepo,
  ProjectGithubView,
} from '@pm/shared';

import type { FetchedCommit, FetchedPullRequest } from './github-api.service';

const DAY_MS = 86_400_000;
/** The project tab's heatmap and commit list. */
const VIEW_DAYS = 90;
/** /github's grid. */
const GRID_WEEKS = 16;
const ACTIVITY_LIMIT = 40;

export function toLinkedRepo(r: ProjectRepo): LinkedRepo {
  return {
    id: r.id,
    githubRepoId: r.githubRepoId,
    fullName: r.fullName,
    lastSyncedAt: r.lastSyncedAt?.toISOString() ?? null,
    syncError: r.syncError,
    linkedAt: r.createdAt.toISOString(),
  };
}

const latest = (rows: ProjectRepo[]) =>
  rows.reduce<Date | null>(
    (max, r) => (r.lastSyncedAt && (!max || r.lastSyncedAt > max) ? r.lastSyncedAt : max),
    null,
  );

type CommitRow = typeof githubCommits.$inferSelect & { repoFullName: string };
type PullRow = typeof githubPullRequests.$inferSelect & { repoFullName: string };

const toCommit = (c: CommitRow): GithubCommit => ({
  sha: c.sha,
  message: c.message,
  authorName: c.authorName,
  authorEmail: c.authorEmail,
  committedAt: c.committedAt.toISOString(),
  htmlUrl: c.htmlUrl,
  repoFullName: c.repoFullName,
});

const toPull = (p: PullRow): GithubPullRequest => ({
  number: p.number,
  title: p.title,
  state: p.state,
  isDraft: p.isDraft,
  authorLogin: p.authorLogin,
  authorAvatarUrl: p.authorAvatarUrl,
  htmlUrl: p.htmlUrl,
  createdAt: p.createdAt.toISOString(),
  updatedAt: p.updatedAt.toISOString(),
  mergedAt: p.mergedAt?.toISOString() ?? null,
  repoFullName: p.repoFullName,
  repoId: p.repoId,
});

/** project_repos, github_commits and github_pull_requests. Callers check the project is the user's. */
@Injectable()
export class GithubRepository {
  async links(projectId: string): Promise<ProjectRepo[]> {
    return db
      .select()
      .from(projectRepos)
      .where(eq(projectRepos.projectId, projectId))
      .orderBy(asc(projectRepos.createdAt));
  }

  /** Null if that repo is already linked to this project (the unique index decides). */
  async link(
    projectId: string,
    githubRepoId: string,
    fullName: string,
  ): Promise<ProjectRepo | null> {
    const rows = await db
      .insert(projectRepos)
      .values({ projectId, githubRepoId, fullName })
      .onConflictDoNothing({ target: [projectRepos.projectId, projectRepos.githubRepoId] })
      .returning();
    return rows.at(0) ?? null;
  }

  /** Its commits and pull requests go with it (cascade). */
  async unlink(projectId: string, linkId: string): Promise<boolean> {
    const rows = await db
      .delete(projectRepos)
      .where(and(eq(projectRepos.id, linkId), eq(projectRepos.projectId, projectId)))
      .returning({ id: projectRepos.id });
    return rows.length > 0;
  }

  /** A link and the user who owns its project. */
  async linkWithOwner(linkId: string): Promise<{ link: ProjectRepo; userId: string } | null> {
    const rows = await db
      .select({ link: projectRepos, userId: projects.userId })
      .from(projectRepos)
      .innerJoin(projects, eq(projects.id, projectRepos.projectId))
      .where(eq(projectRepos.id, linkId))
      .limit(1);
    return rows.at(0) ?? null;
  }

  /** Every link whose owner has GitHub connected: what the 30-minute sync visits. */
  async syncableLinks(): Promise<{ linkId: string; userId: string }[]> {
    return db
      .select({ linkId: projectRepos.id, userId: projects.userId })
      .from(projectRepos)
      .innerJoin(projects, eq(projects.id, projectRepos.projectId))
      .innerJoin(githubAccounts, eq(githubAccounts.userId, projects.userId))
      .orderBy(asc(projectRepos.lastSyncedAt));
  }

  /** All of one user's links (for syncing them after connecting). */
  async userLinkIds(userId: string): Promise<string[]> {
    const rows = await db
      .select({ id: projectRepos.id })
      .from(projectRepos)
      .innerJoin(projects, eq(projects.id, projectRepos.projectId))
      .where(eq(projects.userId, userId));
    return rows.map((r) => r.id);
  }

  /**
   * One sync's results, in one transaction: commits added (a commit never
   * changes, so a known sha is left alone), pull requests added or brought
   * up to date, the name refreshed (renames), the error cleared.
   */
  async saveSync(
    linkId: string,
    fullName: string,
    commits: FetchedCommit[],
    pulls: FetchedPullRequest[],
  ): Promise<void> {
    const now = new Date();
    await db.transaction(async (tx) => {
      for (let i = 0; i < commits.length; i += 100) {
        await tx
          .insert(githubCommits)
          .values(commits.slice(i, i + 100).map((c) => ({ ...c, repoId: linkId, syncedAt: now })))
          .onConflictDoUpdate({
            target: [githubCommits.repoId, githubCommits.sha],
            set: { syncedAt: now, htmlUrl: sql`excluded.html_url` },
          });
      }
      if (pulls.length > 0) {
        await tx
          .insert(githubPullRequests)
          .values(pulls.map((p) => ({ ...p, repoId: linkId, syncedAt: now })))
          .onConflictDoUpdate({
            target: [githubPullRequests.repoId, githubPullRequests.number],
            set: {
              title: sql`excluded.title`,
              state: sql`excluded.state`,
              isDraft: sql`excluded.is_draft`,
              authorLogin: sql`excluded.author_login`,
              authorAvatarUrl: sql`excluded.author_avatar_url`,
              htmlUrl: sql`excluded.html_url`,
              updatedAt: sql`excluded.updated_at`,
              closedAt: sql`excluded.closed_at`,
              mergedAt: sql`excluded.merged_at`,
              raw: sql`excluded.raw`,
              syncedAt: now,
            },
          });
      }
      await tx
        .update(projectRepos)
        .set({ fullName, lastSyncedAt: now, syncError: null })
        .where(eq(projectRepos.id, linkId));
    });
  }

  async markSyncError(linkId: string, message: string): Promise<void> {
    await db
      .update(projectRepos)
      .set({ syncError: message.slice(0, 300) })
      .where(eq(projectRepos.id, linkId));
  }

  /** The project's GitHub tab: commits and heatmap over 90 days (days in `timeZone`). */
  async projectView(projectId: string, timeZone: string): Promise<ProjectGithubView> {
    const links = await this.links(projectId);
    const empty: ProjectGithubView = {
      linkedRepos: [],
      commits: [],
      pullRequests: [],
      stats: { commitsLast90d: 0, activeDaysLast90d: 0, openPullRequests: 0, heatmap: [] },
      lastSyncedAt: null,
    };
    if (links.length === 0) return empty;
    const ids = links.map((l) => l.id);
    const since = new Date(Date.now() - VIEW_DAYS * DAY_MS);
    // Grouped by position: each zone parameter is its own $n, which Postgres won't match.
    const day = sql<string>`to_char(${githubCommits.committedAt} at time zone ${timeZone}, 'YYYY-MM-DD')`;

    const [commits, pulls, heatmap, open] = await Promise.all([
      db
        .select({ c: githubCommits, repoFullName: projectRepos.fullName })
        .from(githubCommits)
        .innerJoin(projectRepos, eq(projectRepos.id, githubCommits.repoId))
        .where(and(inArray(githubCommits.repoId, ids), gte(githubCommits.committedAt, since)))
        .orderBy(desc(githubCommits.committedAt))
        .limit(30),
      db
        .select({ p: githubPullRequests, repoFullName: projectRepos.fullName })
        .from(githubPullRequests)
        .innerJoin(projectRepos, eq(projectRepos.id, githubPullRequests.repoId))
        .where(inArray(githubPullRequests.repoId, ids))
        .orderBy(desc(githubPullRequests.updatedAt))
        .limit(10),
      db
        .select({ date: day, count: sql<number>`count(*)::int` })
        .from(githubCommits)
        .where(and(inArray(githubCommits.repoId, ids), gte(githubCommits.committedAt, since)))
        .groupBy(sql`1`)
        .orderBy(sql`1`),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(githubPullRequests)
        .where(and(inArray(githubPullRequests.repoId, ids), eq(githubPullRequests.state, 'open'))),
    ]);

    return {
      linkedRepos: links.map(toLinkedRepo),
      commits: commits.map((r) => toCommit({ ...r.c, repoFullName: r.repoFullName })),
      pullRequests: pulls.map((r) => toPull({ ...r.p, repoFullName: r.repoFullName })),
      stats: {
        commitsLast90d: heatmap.reduce((sum, d) => sum + d.count, 0),
        activeDaysLast90d: heatmap.length,
        openPullRequests: open.at(0)?.n ?? 0,
        heatmap,
      },
      lastSyncedAt: latest(links)?.toISOString() ?? null,
    };
  }

  /** /github: every linked repo of the user's, weekly commits per project, recent activity. */
  async overview(userId: string, timeZone: string): Promise<GithubOverview> {
    const rows = await db
      .select({ link: projectRepos, project: projects })
      .from(projectRepos)
      .innerJoin(projects, eq(projects.id, projectRepos.projectId))
      .where(eq(projects.userId, userId))
      .orderBy(asc(projects.name), asc(projectRepos.createdAt));

    // Mondays of the last 16 weeks where the user is (Postgres weeks start on Monday).
    const weekRows = await db.execute<{ week: string }>(sql`
      select to_char(w, 'YYYY-MM-DD') as week
      from generate_series(
        date_trunc('week', now() at time zone ${timeZone}) - interval '${sql.raw(String(GRID_WEEKS - 1))} weeks',
        date_trunc('week', now() at time zone ${timeZone}),
        interval '1 week'
      ) as w
    `);
    const weeks = weekRows.map((r) => r.week);
    if (rows.length === 0) {
      return { repos: [], weeks, grid: [], activity: [], lastSyncedAt: null };
    }

    const ids = rows.map((r) => r.link.id);
    const weekOf = sql<string>`to_char(date_trunc('week', ${githubCommits.committedAt} at time zone ${timeZone}), 'YYYY-MM-DD')`;
    const gridFrom = new Date(Date.now() - (GRID_WEEKS * 7 + 7) * DAY_MS);
    const weekAgo = new Date(Date.now() - 7 * DAY_MS);

    const [weekly, recent, open, commits, pulls] = await Promise.all([
      db
        .select({ projectId: projectRepos.projectId, week: weekOf, n: sql<number>`count(*)::int` })
        .from(githubCommits)
        .innerJoin(projectRepos, eq(projectRepos.id, githubCommits.repoId))
        .where(and(inArray(githubCommits.repoId, ids), gte(githubCommits.committedAt, gridFrom)))
        .groupBy(sql`1`, sql`2`),
      db
        .select({ repoId: githubCommits.repoId, n: sql<number>`count(*)::int` })
        .from(githubCommits)
        .where(and(inArray(githubCommits.repoId, ids), gte(githubCommits.committedAt, weekAgo)))
        .groupBy(githubCommits.repoId),
      db
        .select({ repoId: githubPullRequests.repoId, n: sql<number>`count(*)::int` })
        .from(githubPullRequests)
        .where(and(inArray(githubPullRequests.repoId, ids), eq(githubPullRequests.state, 'open')))
        .groupBy(githubPullRequests.repoId),
      db
        .select({
          c: githubCommits,
          repoFullName: projectRepos.fullName,
          gid: projectRepos.githubRepoId,
        })
        .from(githubCommits)
        .innerJoin(projectRepos, eq(projectRepos.id, githubCommits.repoId))
        .where(inArray(githubCommits.repoId, ids))
        .orderBy(desc(githubCommits.committedAt))
        .limit(ACTIVITY_LIMIT * 2),
      db
        .select({
          p: githubPullRequests,
          repoFullName: projectRepos.fullName,
          gid: projectRepos.githubRepoId,
        })
        .from(githubPullRequests)
        .innerJoin(projectRepos, eq(projectRepos.id, githubPullRequests.repoId))
        .where(inArray(githubPullRequests.repoId, ids))
        .orderBy(desc(githubPullRequests.updatedAt))
        .limit(ACTIVITY_LIMIT * 2),
    ]);

    const count = (list: { repoId: string; n: number }[], id: string) =>
      list.find((r) => r.repoId === id)?.n ?? 0;
    const projectsInOrder = [...new Map(rows.map((r) => [r.project.id, r.project])).values()];

    // The same repo linked to two projects shows once in the feed.
    const seen = new Set<string>();
    const keyed: { key: string; item: GithubActivityItem }[] = [
      ...commits.map((r) => ({
        key: `c:${r.gid}:${r.c.sha}`,
        item: {
          kind: 'commit' as const,
          at: r.c.committedAt.toISOString(),
          commit: toCommit({ ...r.c, repoFullName: r.repoFullName }),
        },
      })),
      ...pulls.map((r) => ({
        key: `p:${r.gid}:${String(r.p.number)}`,
        item: {
          kind: 'pull_request' as const,
          at: r.p.updatedAt.toISOString(),
          pullRequest: toPull({ ...r.p, repoFullName: r.repoFullName }),
        },
      })),
    ];
    const activity = keyed
      .filter(({ key }) => !seen.has(key) && Boolean(seen.add(key)))
      .map(({ item }) => item)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, ACTIVITY_LIMIT);

    return {
      repos: rows.map(({ link, project }) => ({
        ...toLinkedRepo(link),
        projectId: project.id,
        projectName: project.name,
        projectColor: project.color,
        commitsLast7d: count(recent, link.id),
        openPullRequests: count(open, link.id),
      })),
      weeks,
      grid: projectsInOrder.map((p) => ({
        projectId: p.id,
        projectName: p.name,
        projectColor: p.color,
        counts: weeks.map((w) => weekly.find((r) => r.projectId === p.id && r.week === w)?.n ?? 0),
      })),
      activity,
      lastSyncedAt: latest(rows.map((r) => r.link))?.toISOString() ?? null,
    };
  }
}
