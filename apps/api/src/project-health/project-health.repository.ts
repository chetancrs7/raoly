import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  db,
  desc,
  eq,
  lte,
  type ProjectHealthSnapshot,
  projectHealthSnapshots,
  projects,
  sql,
} from '@pm/db';
import {
  HEALTH_COMPONENT_KEYS,
  HEALTH_WEIGHTS,
  type HealthComponent,
  type HealthComponentKey,
  type HealthLabel,
  healthLabel,
  type HealthSnapshot,
  type ProjectHealth,
} from '@pm/shared';

const DAY_MS = 86_400_000;

/** What a snapshot row's `components` holds: the whole breakdown, so it renders as it was. */
interface SnapshotPayload {
  version: 2;
  scoreLabel: HealthLabel;
  components: HealthComponent[];
}

const LABELS: Record<HealthComponentKey, string> = {
  deadlineAdherence: 'Deadline adherence',
  timeBudgetBurn: 'Time budget',
  activityRecency: 'Activity',
  taskVelocity: 'Velocity',
  overdueRatio: 'Overdue',
  commitFrequency: 'Commits',
};

/** A snapshot row as health. Older rows (the demo seed) hold only ratios per key. */
function toHealth(row: ProjectHealthSnapshot): Omit<ProjectHealth, 'live'> {
  const payload = row.components as unknown;
  const isNew =
    typeof payload === 'object' &&
    payload !== null &&
    (payload as Partial<SnapshotPayload>).version === 2;
  let components: HealthComponent[];
  if (isNew) {
    components = (payload as SnapshotPayload).components;
  } else {
    const ratios = (payload ?? {}) as Record<string, unknown>;
    components = HEALTH_COMPONENT_KEYS.map((key) => {
      const raw = ratios[key];
      const value = typeof raw === 'number' ? Math.max(0, Math.min(1, raw)) : 0;
      return {
        key,
        label: LABELS[key],
        value,
        weight: HEALTH_WEIGHTS[key],
        contribution: Math.round(value * HEALTH_WEIGHTS[key] * 10_000) / 10_000,
        detail: 'From an earlier snapshot, before details were kept',
        present: typeof raw === 'number',
      };
    });
  }
  return {
    projectId: row.projectId,
    score: row.score,
    scoreLabel: isNew ? (payload as SnapshotPayload).scoreLabel : healthLabel(row.score),
    components,
    computedAt: row.snapshotAt.toISOString(),
  };
}

/** `project_health_snapshots`. Callers check the project is the user's. */
@Injectable()
export class ProjectHealthRepository {
  async save(health: Omit<ProjectHealth, 'live'>): Promise<void> {
    const payload: SnapshotPayload = {
      version: 2,
      scoreLabel: health.scoreLabel,
      components: health.components,
    };
    await db.insert(projectHealthSnapshots).values({
      projectId: health.projectId,
      score: health.score,
      // The column was typed for the old ratio map; it's jsonb either way.
      components: payload as unknown as Record<string, number>,
      snapshotAt: new Date(health.computedAt),
    });
  }

  async latest(projectId: string): Promise<Omit<ProjectHealth, 'live'> | null> {
    const rows = await db
      .select()
      .from(projectHealthSnapshots)
      .where(eq(projectHealthSnapshots.projectId, projectId))
      .orderBy(desc(projectHealthSnapshots.snapshotAt))
      .limit(1);
    const row = rows.at(0);
    return row ? toHealth(row) : null;
  }

  /** One point per day (that day's last snapshot, in `timeZone`), oldest first. */
  async history(projectId: string, days: number, timeZone: string): Promise<HealthSnapshot[]> {
    const since = new Date(Date.now() - days * DAY_MS);
    const rows = await db.execute<{ score: number; snapshot_at: string | Date }>(sql`
      select distinct on (day) score, snapshot_at from (
        select score, snapshot_at, (snapshot_at at time zone ${timeZone})::date as day
        from project_health_snapshots
        where project_id = ${projectId} and snapshot_at >= ${since.toISOString()}
      ) s
      order by day, snapshot_at desc
    `);
    return rows
      .map((r) => ({ score: r.score, snapshotAt: new Date(r.snapshot_at).toISOString() }))
      .sort((a, b) => a.snapshotAt.localeCompare(b.snapshotAt));
  }

  /** The latest score from at least 7 days ago, or null if there's none that old. */
  async scoreWeekAgo(projectId: string, now = new Date()): Promise<number | null> {
    const rows = await db
      .select({ score: projectHealthSnapshots.score })
      .from(projectHealthSnapshots)
      .where(
        and(
          eq(projectHealthSnapshots.projectId, projectId),
          lte(projectHealthSnapshots.snapshotAt, new Date(now.getTime() - 7 * DAY_MS)),
        ),
      )
      .orderBy(desc(projectHealthSnapshots.snapshotAt))
      .limit(1);
    return rows.at(0)?.score ?? null;
  }

  /** A user's active projects. */
  async activeProjects(userId: string) {
    return db
      .select({
        id: projects.id,
        name: projects.name,
        color: projects.color,
        budgetMinutes: projects.budgetMinutes,
      })
      .from(projects)
      .where(and(eq(projects.userId, userId), eq(projects.status, 'active')))
      .orderBy(asc(projects.name));
  }

  /** Every active project (all users): the nightly run. */
  async allActiveProjects() {
    return db
      .select({ id: projects.id, budgetMinutes: projects.budgetMinutes })
      .from(projects)
      .where(eq(projects.status, 'active'));
  }
}
