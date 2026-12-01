import { Injectable } from '@nestjs/common';
import { and, count, db, desc, eq, gte, lte, projects, type SQL, sql, timeEntries } from '@pm/db';
import type {
  TimeEntry,
  TimeEntryFilter,
  TimeEntrySource,
  TimeEntrySummary,
  TimeEntrySummaryBucket,
  TimeEntrySummaryQuery,
} from '@pm/shared';

type Row = typeof timeEntries.$inferSelect;

export interface NewEntry {
  projectId: string;
  taskId: string | null;
  description: string | null;
  startedAt: Date;
  endedAt: Date;
  durationMinutes: number;
  isBillable: boolean;
  source: TimeEntrySource;
}

export interface EntryPatch {
  description?: string | null;
  isBillable?: boolean;
  startedAt?: Date;
  endedAt?: Date;
  durationMinutes?: number;
}

/**
 * Every Drizzle query for time entries. Each one is scoped to `userId`, so
 * another user's entry is indistinguishable from a missing one.
 */
@Injectable()
export class TimeEntriesRepository {
  /** Newest first. `from`/`to` bound `startedAt`, inclusive. */
  async list(
    userId: string,
    filter: TimeEntryFilter,
    page: number,
    pageSize: number,
  ): Promise<{ items: TimeEntry[]; total: number }> {
    const where = and(
      eq(timeEntries.userId, userId),
      filter.projectId ? eq(timeEntries.projectId, filter.projectId) : undefined,
      filter.taskId ? eq(timeEntries.taskId, filter.taskId) : undefined,
      filter.from ? gte(timeEntries.startedAt, new Date(filter.from)) : undefined,
      filter.to ? lte(timeEntries.startedAt, new Date(filter.to)) : undefined,
      filter.source ? eq(timeEntries.source, filter.source) : undefined,
      // billableOnly=false means "don't filter", not "non-billable only".
      filter.billableOnly ? eq(timeEntries.isBillable, true) : undefined,
    );

    const [rows, totals] = await Promise.all([
      db
        .select()
        .from(timeEntries)
        .where(where)
        .orderBy(desc(timeEntries.startedAt), desc(timeEntries.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ total: count() }).from(timeEntries).where(where),
    ]);

    return { items: rows.map(toTimeEntry), total: totals.at(0)?.total ?? 0 };
  }

  async findById(userId: string, id: string): Promise<TimeEntry | null> {
    const row = (
      await db
        .select()
        .from(timeEntries)
        .where(and(eq(timeEntries.id, id), eq(timeEntries.userId, userId)))
        .limit(1)
    ).at(0);
    return row ? toTimeEntry(row) : null;
  }

  async create(userId: string, input: NewEntry): Promise<TimeEntry> {
    const row = (
      await db
        .insert(timeEntries)
        .values({
          userId,
          ...input,
          isPomodoro: input.source === 'pomodoro',
        })
        .returning()
    ).at(0);
    if (!row) throw new Error('Insert returned no row');
    return toTimeEntry(row);
  }

  async update(userId: string, id: string, patch: EntryPatch): Promise<TimeEntry | null> {
    const row = (
      await db
        .update(timeEntries)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(timeEntries.id, id), eq(timeEntries.userId, userId)))
        .returning()
    ).at(0);
    return row ? toTimeEntry(row) : null;
  }

  /** Returns the deleted entry, or null if there was none to delete. */
  async delete(userId: string, id: string): Promise<TimeEntry | null> {
    const row = (
      await db
        .delete(timeEntries)
        .where(and(eq(timeEntries.id, id), eq(timeEntries.userId, userId)))
        .returning()
    ).at(0);
    return row ? toTimeEntry(row) : null;
  }

  /**
   * Totals per project, UTC day or source for entries with
   * `from <= startedAt <= to`. One grouped query; the aggregates are cast to
   * int so the driver returns numbers.
   */
  async summary(userId: string, query: TimeEntrySummaryQuery): Promise<TimeEntrySummary> {
    const where = and(
      eq(timeEntries.userId, userId),
      gte(timeEntries.startedAt, new Date(query.from)),
      lte(timeEntries.startedAt, new Date(query.to)),
    );
    const totals = {
      totalMinutes: sql<number>`sum(${timeEntries.durationMinutes})::int`,
      // coalesce: a group with no billable entries sums to NULL.
      billableMinutes: sql<number>`coalesce(sum(${timeEntries.durationMinutes}) filter (where ${timeEntries.isBillable}), 0)::int`,
      entryCount: sql<number>`count(*)::int`,
    };

    let buckets: TimeEntrySummaryBucket[];
    if (query.groupBy === 'project') {
      buckets = await db
        .select({ key: timeEntries.projectId, label: projects.name, ...totals })
        .from(timeEntries)
        .innerJoin(projects, eq(projects.id, timeEntries.projectId))
        .where(where)
        .groupBy(timeEntries.projectId, projects.name)
        .orderBy(desc(totals.totalMinutes), projects.name);
    } else if (query.groupBy === 'day') {
      // UTC calendar days, so bucket boundaries don't depend on the DB server's zone.
      const day: SQL<string> = sql<string>`to_char(${timeEntries.startedAt} at time zone 'UTC', 'YYYY-MM-DD')`;
      buckets = await db
        .select({ key: day, label: day, ...totals })
        .from(timeEntries)
        .where(where)
        .groupBy(day)
        .orderBy(day);
    } else {
      buckets = await db
        .select({ key: timeEntries.source, label: timeEntries.source, ...totals })
        .from(timeEntries)
        .where(where)
        .groupBy(timeEntries.source)
        .orderBy(desc(totals.totalMinutes));
    }

    return {
      from: query.from,
      to: query.to,
      groupBy: query.groupBy,
      totalMinutes: buckets.reduce((s, b) => s + b.totalMinutes, 0),
      billableMinutes: buckets.reduce((s, b) => s + b.billableMinutes, 0),
      buckets,
    };
  }
}

/** DB row → API shape (ISO strings, no internal columns). */
function toTimeEntry(row: Row): TimeEntry {
  return {
    id: row.id,
    userId: row.userId,
    projectId: row.projectId,
    taskId: row.taskId,
    description: row.description,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt ? row.endedAt.toISOString() : null,
    durationMinutes: row.durationMinutes,
    isBillable: row.isBillable,
    isPomodoro: row.isPomodoro,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
