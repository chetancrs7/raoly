import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  db,
  desc,
  emailLog,
  eq,
  gte,
  inArray,
  lt,
  projects,
  sql,
  tasks,
  timeEntries,
} from '@pm/db';

const OPEN = ['todo', 'in_progress', 'blocked'] as const;
/** Lists in the email stop here (the counts are still exact). */
export const DIGEST_LIST_LIMIT = 10;

export interface ProjectTime {
  name: string;
  color: string | null;
  minutes: number;
}

export interface DigestTask {
  title: string;
  projectName: string;
  /** completedAt for done tasks, dueAt for overdue ones. */
  at: Date | null;
}

/** The numbers and lists a digest is made of. Every query is scoped to one user. */
@Injectable()
export class DigestDataRepository {
  /**
   * Entries started in [from, to), per project, most time first. (A running
   * timer lives in Redis until stopped, so it isn't counted.)
   */
  async timeByProject(
    userId: string,
    from: Date,
    to: Date,
  ): Promise<{ total: number; billable: number; projects: ProjectTime[] }> {
    const minutes = sql<number>`coalesce(sum(${timeEntries.durationMinutes}), 0)::int`;
    const billable = sql<number>`coalesce(sum(${timeEntries.durationMinutes}) filter (where ${timeEntries.isBillable}), 0)::int`;
    const rows = await db
      .select({ name: projects.name, color: projects.color, minutes, billable })
      .from(timeEntries)
      .innerJoin(projects, eq(projects.id, timeEntries.projectId))
      .where(
        and(
          eq(timeEntries.userId, userId),
          gte(timeEntries.startedAt, from),
          lt(timeEntries.startedAt, to),
        ),
      )
      .groupBy(projects.id, projects.name, projects.color)
      .orderBy(desc(minutes), asc(projects.name));
    return {
      total: rows.reduce((s, r) => s + r.minutes, 0),
      billable: rows.reduce((s, r) => s + r.billable, 0),
      projects: rows
        .filter((r) => r.minutes > 0)
        .map(({ name, color, minutes: m }) => ({ name, color, minutes: m })),
    };
  }

  /** Tasks completed in [from, to): how many, and the latest few. */
  async completed(
    userId: string,
    from: Date,
    to: Date,
  ): Promise<{ count: number; items: DigestTask[] }> {
    const where = and(
      eq(tasks.userId, userId),
      eq(tasks.status, 'done'),
      gte(tasks.completedAt, from),
      lt(tasks.completedAt, to),
    );
    return this.countAndList(where, desc(tasks.completedAt), tasks.completedAt);
  }

  /** Open tasks due before `now`: how many, and the oldest few. */
  async overdue(userId: string, now: Date): Promise<{ count: number; items: DigestTask[] }> {
    const where = and(
      eq(tasks.userId, userId),
      inArray(tasks.status, [...OPEN]),
      lt(tasks.dueAt, now),
    );
    return this.countAndList(where, asc(tasks.dueAt), tasks.dueAt);
  }

  /** When the last digest went out (scheduled or preview). */
  async lastDigestAt(userId: string): Promise<Date | null> {
    const rows = await db
      .select({ sentAt: emailLog.sentAt })
      .from(emailLog)
      .where(and(eq(emailLog.userId, userId), eq(emailLog.kind, 'digest')))
      .orderBy(desc(emailLog.sentAt))
      .limit(1);
    return rows.at(0)?.sentAt ?? null;
  }

  private async countAndList(
    where: ReturnType<typeof and>,
    order: ReturnType<typeof asc>,
    at: typeof tasks.completedAt | typeof tasks.dueAt,
  ): Promise<{ count: number; items: DigestTask[] }> {
    const [counted, items] = await Promise.all([
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(tasks)
        .where(where),
      db
        .select({ title: tasks.title, projectName: projects.name, at })
        .from(tasks)
        .innerJoin(projects, eq(projects.id, tasks.projectId))
        .where(where)
        .orderBy(order, asc(tasks.title))
        .limit(DIGEST_LIST_LIMIT),
    ]);
    return { count: counted.at(0)?.n ?? 0, items };
  }
}
