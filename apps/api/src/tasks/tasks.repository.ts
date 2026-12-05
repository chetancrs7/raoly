import { Injectable } from '@nestjs/common';
import {
  and,
  arrayOverlaps,
  asc,
  count,
  db,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  lt,
  ne,
  notInArray,
  type SQL,
  sql,
  tasks,
} from '@pm/db';
import type { CreateTaskInput, Task, TaskFilter, TaskStatus, UpdateTaskInput } from '@pm/shared';

import { escapeLike } from '../common/db/escape-like';
import { TaskDependenciesRepository } from './task-dependencies.repository';

type TaskRow = typeof tasks.$inferSelect;
// Column values, or SQL evaluated by Postgres (e.g. coalesce on completed_at).
type TaskPatch = {
  [K in keyof typeof tasks.$inferInsert]?: (typeof tasks.$inferInsert)[K] | SQL;
};

/**
 * How `completedAt` changes on update; the service decides, keeping the
 * invariant "completedAt is set exactly when status is done".
 * - a Date: set it
 * - null: clear it
 * - 'keepOrNow': keep the existing timestamp, or stamp now if there is none
 */
export type CompletedAtChange = Date | null | 'keepOrNow';

export type TaskFieldsPatch = Omit<UpdateTaskInput, 'completedAt'> & {
  completedAt?: CompletedAtChange;
};

const CLOSED_STATUSES: TaskStatus[] = ['done', 'cancelled'];

// Text columns sort alphabetically (done before todo, high before urgent), so
// rank them explicitly: open work first, most urgent first, soonest due first.
const statusRank = sql`case ${tasks.status}
  when 'in_progress' then 0 when 'todo' then 1 when 'blocked' then 2
  when 'done' then 3 else 4 end`;
const priorityRank = sql`case ${tasks.priority}
  when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 else 3 end`;
const listOrder = [
  asc(statusRank),
  // A manual board order wins; 0 (never reordered) falls through to priority and due date.
  asc(tasks.position),
  asc(priorityRank),
  asc(tasks.dueAt), // Postgres puts NULLs last for ASC: undated tasks after dated ones
  desc(tasks.createdAt),
  desc(tasks.id), // tie-breaker so pages never overlap
];

/**
 * Where a task lands in a column: after the last one if the column has a
 * manual order (any position above 0), otherwise 0, so a column nobody has
 * reordered keeps its automatic order (priority, then due date).
 */
function appendPosition(projectId: SQL, status: TaskStatus): SQL<number> {
  return sql<number>`(select case when max(t2.position) > 0 then max(t2.position) + 1 else 0 end
    from tasks t2 where t2.project_id = ${projectId} and t2.status = ${status})`;
}

/** For an update setting `status`: the end of the new column; unchanged if the status is the same. */
function movedPosition(status: TaskStatus): SQL<number> {
  return sql<number>`case when "tasks"."status" = ${status} then "tasks"."position"
    else ${appendPosition(sql.raw('"tasks"."project_id"'), status)} end`;
}

/**
 * A column's new order after a drag: the listed tasks in their new order,
 * with each unlisted one (filtered out of the view, or a subtask) kept right
 * after the listed task it followed before, so hidden tasks don't jump.
 */
export function mergeOrder(current: string[], ordered: string[]): string[] {
  const listed = new Set(ordered);
  const followers = new Map<string | null, string[]>();
  let anchor: string | null = null;
  for (const id of current) {
    if (listed.has(id)) {
      anchor = id;
      continue;
    }
    followers.set(anchor, [...(followers.get(anchor) ?? []), id]);
  }
  return [
    ...(followers.get(null) ?? []),
    ...ordered.flatMap((id) => [id, ...(followers.get(id) ?? [])]),
  ];
}

/**
 * Every Drizzle query for tasks lives here; the service stays query-free.
 * Every query is scoped to `userId`: another user's task is indistinguishable
 * from a missing one. `description_embedding` is never selected into the API shape.
 */
@Injectable()
export class TasksRepository {
  constructor(private readonly dependencies: TaskDependenciesRepository) {}

  /** Rows → API tasks, with each one's open-blocker count (one grouped query). */
  private async withCounts(rows: TaskRow[]): Promise<Task[]> {
    const counts = await this.dependencies.countsByTaskId(rows.map((r) => r.id));
    return rows.map((r) => toTask(r, counts.get(r.id) ?? 0));
  }

  private async oneWithCount(row: TaskRow | undefined): Promise<Task | null> {
    return row ? ((await this.withCounts([row])).at(0) ?? null) : null;
  }

  async list(
    userId: string,
    filter: TaskFilter,
    page: number,
    pageSize: number,
  ): Promise<{ items: Task[]; total: number }> {
    const where = and(
      eq(tasks.userId, userId),
      filter.projectId ? eq(tasks.projectId, filter.projectId) : undefined,
      filter.parentTaskId ? eq(tasks.parentTaskId, filter.parentTaskId) : undefined,
      filter.rootOnly ? isNull(tasks.parentTaskId) : undefined,
      filter.status ? eq(tasks.status, filter.status) : undefined,
      filter.priority ? eq(tasks.priority, filter.priority) : undefined,
      filter.search ? ilike(tasks.title, `%${escapeLike(filter.search)}%`) : undefined,
      filter.dueBefore ? lt(tasks.dueAt, new Date(filter.dueBefore)) : undefined,
      filter.dueAfter ? gt(tasks.dueAt, new Date(filter.dueAfter)) : undefined,
      // Overdue: due in the past and still open. lt() is false for NULL dueAt.
      filter.overdueOnly
        ? and(lt(tasks.dueAt, new Date()), notInArray(tasks.status, CLOSED_STATUSES))
        : undefined,
      filter.noDueDate ? isNull(tasks.dueAt) : undefined,
      // "Has any of these tags" (Postgres array overlap, &&).
      filter.tags?.length ? arrayOverlaps(tasks.tags, filter.tags) : undefined,
    );

    const [rows, totals] = await Promise.all([
      db
        .select()
        .from(tasks)
        .where(where)
        .orderBy(...listOrder)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ total: count() }).from(tasks).where(where),
    ]);

    return { items: await this.withCounts(rows), total: totals[0]?.total ?? 0 };
  }

  async findById(userId: string, taskId: string): Promise<Task | null> {
    const row = (
      await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))
        .limit(1)
    ).at(0);
    return this.oneWithCount(row);
  }

  /** Every task in a project (roots and subtasks), in list order. */
  async findAllByProject(userId: string, projectId: string): Promise<Task[]> {
    const rows = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, userId), eq(tasks.projectId, projectId)))
      .orderBy(...listOrder);
    return this.withCounts(rows);
  }

  async create(userId: string, input: CreateTaskInput): Promise<Task> {
    const row = (
      await db
        .insert(tasks)
        .values({
          userId,
          projectId: input.projectId,
          parentTaskId: input.parentTaskId ?? null,
          title: input.title,
          description: input.description ?? null,
          status: input.status,
          priority: input.priority,
          estimatedMinutes: input.estimatedMinutes ?? null,
          dueAt: input.dueAt ? new Date(input.dueAt) : null,
          completedAt: input.status === 'done' ? new Date() : null,
          tags: input.tags ?? null,
          position: appendPosition(sql`${input.projectId}`, input.status),
        })
        .returning()
    ).at(0);
    if (!row) throw new Error('Task insert returned no row');
    return toTask(row, 0); // nothing can block a task that didn't exist
  }

  /** Partial update; only the fields present in `input` change. */
  async update(userId: string, taskId: string, input: TaskFieldsPatch): Promise<Task | null> {
    const patch: TaskPatch = { updatedAt: new Date() };
    if (input.title !== undefined) patch.title = input.title;
    if (input.description !== undefined) patch.description = input.description;
    if (input.status !== undefined) {
      patch.status = input.status;
      patch.position = movedPosition(input.status);
    }
    if (input.priority !== undefined) patch.priority = input.priority;
    if (input.estimatedMinutes !== undefined) patch.estimatedMinutes = input.estimatedMinutes;
    if (input.dueAt !== undefined) patch.dueAt = new Date(input.dueAt);
    if (input.tags !== undefined) patch.tags = input.tags;
    if (input.completedAt !== undefined) {
      patch.completedAt =
        input.completedAt === 'keepOrNow'
          ? sql`coalesce(${tasks.completedAt}, now())`
          : input.completedAt;
    }

    const row = (
      await db
        .update(tasks)
        .set(patch)
        .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))
        .returning()
    ).at(0);
    return this.oneWithCount(row);
  }

  /**
   * Marks an open task done. Returns null if missing, not owned, or already
   * done (the service then returns it unchanged).
   */
  async complete(userId: string, taskId: string): Promise<Task | null> {
    const row = (
      await db
        .update(tasks)
        .set({
          status: 'done',
          completedAt: new Date(),
          position: movedPosition('done'),
          updatedAt: new Date(),
        })
        .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId), ne(tasks.status, 'done')))
        .returning()
    ).at(0);
    return this.oneWithCount(row);
  }

  /**
   * Moves a done or cancelled task back to todo. Returns null if missing,
   * not owned, or already open (the service then returns it unchanged).
   */
  async reopen(userId: string, taskId: string): Promise<Task | null> {
    const row = (
      await db
        .update(tasks)
        .set({
          status: 'todo',
          completedAt: null,
          position: movedPosition('todo'),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tasks.id, taskId),
            eq(tasks.userId, userId),
            inArray(tasks.status, CLOSED_STATUSES),
          ),
        )
        .returning()
    ).at(0);
    return this.oneWithCount(row);
  }

  /**
   * Hard delete. Subtasks go with it (FK cascade); time entries keep their
   * time and lose the link (FK set null).
   */
  async delete(userId: string, taskId: string): Promise<boolean> {
    const deleted = await db
      .delete(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.userId, userId)))
      .returning({ id: tasks.id });
    return deleted.length > 0;
  }

  /**
   * Sets a project column's order (positions 1..n) and moves listed tasks
   * from other columns into it (status, and completedAt kept in step).
   * Listed ids that aren't this user's or this project's are skipped. Only
   * rows whose status or position change are written.
   */
  async reorder(
    userId: string,
    projectId: string,
    status: TaskStatus,
    orderedIds: string[],
  ): Promise<{ updated: number; statusChanged: string[] }> {
    return db.transaction(async (tx) => {
      const mine = and(eq(tasks.userId, userId), eq(tasks.projectId, projectId));
      const column = await tx
        .select({ id: tasks.id, status: tasks.status, position: tasks.position })
        .from(tasks)
        .where(and(mine, eq(tasks.status, status)))
        .orderBy(...listOrder.slice(1))
        .for('update');
      const listed = await tx
        .select({ id: tasks.id, status: tasks.status, position: tasks.position })
        .from(tasks)
        .where(and(mine, inArray(tasks.id, orderedIds)))
        .for('update');
      const known = new Map([...column, ...listed].map((r) => [r.id, r]));
      const ordered = orderedIds.filter((id) => listed.some((r) => r.id === id));
      const statusChanged: string[] = [];
      const final = mergeOrder(
        column.map((r) => r.id),
        ordered,
      );
      for (const [i, id] of final.entries()) {
        const before = known.get(id);
        const position = i + 1;
        if (!before || (before.status === status && before.position === position)) continue;
        const moved = before.status !== status;
        if (moved) statusChanged.push(id);
        await tx
          .update(tasks)
          .set({
            position,
            updatedAt: new Date(),
            ...(moved
              ? {
                  status,
                  completedAt:
                    status === 'done' ? sql`coalesce(${tasks.completedAt}, now())` : null,
                }
              : {}),
          })
          .where(and(mine, eq(tasks.id, id)));
      }
      return { updated: ordered.length, statusChanged };
    });
  }
}

/**
 * Row → API contract (`zTask`): Dates become ISO strings; the embedding is
 * dropped; `blockedByCount` comes from `task_dependencies`.
 */
function toTask(row: TaskRow, blockedByCount: number): Task {
  return {
    id: row.id,
    projectId: row.projectId,
    userId: row.userId,
    parentTaskId: row.parentTaskId,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    estimatedMinutes: row.estimatedMinutes,
    dueAt: row.dueAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    isRecurring: row.isRecurring,
    recurrenceRule: row.recurrenceRule,
    tags: row.tags,
    position: row.position,
    blockedByCount,
    googleTaskId: row.googleTaskId,
    googleCalendarEventId: row.googleCalendarEventId,
    timeBlockStartsAt: row.timeBlockStartsAt?.toISOString() ?? null,
    timeBlockEndsAt: row.timeBlockEndsAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
