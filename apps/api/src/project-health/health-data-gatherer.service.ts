import { Injectable } from '@nestjs/common';
import {
  and,
  db,
  eq,
  githubCommits,
  gte,
  inArray,
  projectRepos,
  sql,
  tasks,
  timeEntries,
} from '@pm/db';

import type { ProjectHealthInput } from './health-calculator';

const DAY_MS = 86_400_000;
const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS);

/**
 * Reads what the health formula needs for one project, in parallel. The
 * caller has already checked the project is the user's. Aggregates are
 * done in SQL (counts, sums, the latest activity) rather than loading rows.
 */
@Injectable()
export class HealthDataGathererService {
  async gather(
    project: { id: string; budgetMinutes: number | null },
    now = new Date(),
  ): Promise<ProjectHealthInput> {
    const projectId = project.id;
    const d14 = daysBefore(now, 14);
    const d28 = daysBefore(now, 28);
    const d30 = daysBefore(now, 30);

    const [completed, open, windows, activity, tracked, commits, repos] = await Promise.all([
      db
        .select({ completedAt: tasks.completedAt, dueAt: tasks.dueAt })
        .from(tasks)
        .where(
          and(
            eq(tasks.projectId, projectId),
            eq(tasks.status, 'done'),
            gte(tasks.completedAt, d30),
          ),
        ),
      db
        .select({ dueAt: tasks.dueAt })
        .from(tasks)
        .where(
          and(
            eq(tasks.projectId, projectId),
            inArray(tasks.status, ['todo', 'in_progress', 'blocked']),
          ),
        ),
      db
        .select({
          last: sql<number>`count(*) filter (where ${tasks.completedAt} >= ${d14.toISOString()})::int`,
          prior: sql<number>`count(*) filter (where ${tasks.completedAt} < ${d14.toISOString()})::int`,
        })
        .from(tasks)
        .where(
          and(
            eq(tasks.projectId, projectId),
            eq(tasks.status, 'done'),
            gte(tasks.completedAt, d28),
          ),
        ),
      db.execute<{ last_at: string | Date | null }>(sql`
        select greatest(
          (select max(updated_at) from tasks where project_id = ${projectId}),
          (select max(started_at) from time_entries where project_id = ${projectId})
        ) as last_at
      `),
      db
        .select({ minutes: sql<number>`coalesce(sum(${timeEntries.durationMinutes}), 0)::int` })
        .from(timeEntries)
        .where(eq(timeEntries.projectId, projectId)),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(githubCommits)
        .innerJoin(projectRepos, eq(projectRepos.id, githubCommits.repoId))
        .where(and(eq(projectRepos.projectId, projectId), gte(githubCommits.committedAt, d14))),
      db
        .select({ id: projectRepos.id })
        .from(projectRepos)
        .where(eq(projectRepos.projectId, projectId))
        .limit(1),
    ]);

    const lastAt = activity.at(0)?.last_at ?? null;
    return {
      projectId,
      budgetMinutes: project.budgetMinutes,
      trackedMinutesTotal: tracked.at(0)?.minutes ?? 0,
      lastActivityAt: lastAt ? new Date(lastAt) : null,
      completedTasks30d: completed.flatMap((t) =>
        t.completedAt ? [{ completedAt: t.completedAt, dueAt: t.dueAt }] : [],
      ),
      openTasks: open,
      completedLast14d: windows.at(0)?.last ?? 0,
      completedPrior14d: windows.at(0)?.prior ?? 0,
      commitsLast14d: commits.at(0)?.n ?? 0,
      hasGithubRepo: repos.length > 0,
      now,
    };
  }
}
