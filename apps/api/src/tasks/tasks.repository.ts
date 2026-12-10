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
  or,
  projects,
  type SQL,
  sql,
  taskDependencies,
  tasks,
  timeEntries,
} from '@pm/db';
import type {
  BulkTaskInput,
  CreateTaskInput,
  LinkedTask,
  SearchTaskResult,
  Task,
  TaskFilter,
  TaskPriority,
  TaskStatus,
  UpdateTaskInput,
} from '@pm/shared';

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

  /**
   * These tasks of the user's and their subtasks (which a move takes
   * along), for the audit log's before and after snapshots.
   */
  async findManyWithSubtasks(userId: string, ids: string[]): Promise<Task[]> {
    if (ids.length === 0) return [];
    const rows = await db
      .select()
      .from(tasks)
      .where(
        and(eq(tasks.userId, userId), or(inArray(tasks.id, ids), inArray(tasks.parentTaskId, ids))),
      );
    return this.withCounts(rows);
  }

  /**
   * Your tasks, in any project, whose title or description mentions pull
   * request `#number` on its own (not #1234 for #123, not other/repo#123) or
   * as `owner/repo#number`. Open ones first, then the latest; 20 at most.
   */
  async mentioningPullRequest(
    userId: string,
    fullName: string,
    number: number,
  ): Promise<LinkedTask[]> {
    const n = String(number);
    // Postgres regexes (ARE), case-insensitive: a bare "#123" not glued to a
    // word or a repo name, or "owner/repo#123"; neither followed by a digit.
    const bare = `(^|[^[:alnum:]_/.-])#${n}([^0-9]|$)`;
    const full = `(^|[^[:alnum:]_.-])${escapeRegex(fullName)}#${n}([^0-9]|$)`;
    const mentions = (col: typeof tasks.title | typeof tasks.description) =>
      or(sql`${col} ~* ${bare}`, sql`${col} ~* ${full}`);
    return db
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
        priority: tasks.priority,
        projectId: tasks.projectId,
        projectName: projects.name,
      })
      .from(tasks)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(eq(tasks.userId, userId), or(mentions(tasks.title), mentions(tasks.description))))
      .orderBy(sql`${tasks.status} in ('done', 'cancelled')`, desc(tasks.updatedAt))
      .limit(20);
  }

  /**
   * Your tasks whose title or description contains `query` (any case,
   * wildcards taken literally), most recently updated first, with their
   * project's name. For the command palette.
   */
  async search(userId: string, query: string, limit: number): Promise<SearchTaskResult[]> {
    const pattern = `%${escapeLike(query)}%`;
    return db
      .select({
        id: tasks.id,
        title: tasks.title,
        status: tasks.status,
        priority: tasks.priority,
        projectId: tasks.projectId,
        projectName: projects.name,
      })
      .from(tasks)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(
        and(
          eq(tasks.userId, userId),
          or(ilike(tasks.title, pattern), ilike(tasks.description, pattern)),
        ),
      )
      .orderBy(desc(tasks.updatedAt), desc(tasks.id))
      .limit(limit);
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
  ): Promise<{ updated: number; statusChanged: { id: string; from: TaskStatus }[] }> {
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
      const statusChanged: { id: string; from: TaskStatus }[] = [];
      const final = mergeOrder(
        column.map((r) => r.id),
        ordered,
      );
      for (const [i, id] of final.entries()) {
        const before = known.get(id);
        const position = i + 1;
        if (!before || (before.status === status && before.position === position)) continue;
        const moved = before.status !== status;
        if (moved) statusChanged.push({ id, from: before.status });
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

  /**
   * One bulk operation, in one transaction with the selected rows locked.
   * Ids that aren't the caller's fail (as if missing); the rest succeed,
   * including ones already in the asked-for state, which aren't written:
   * completing a done task keeps its original `completedAt`. `changed` lists
   * the tasks actually written with their values before, for the Google
   * Tasks mirror and the activity feed.
   */
  async bulkUpdate(userId: string, input: BulkTaskInput): Promise<BulkOutcome> {
    return db.transaction(async (tx) => {
      const owned = await tx
        .select({
          id: tasks.id,
          projectId: tasks.projectId,
          parentTaskId: tasks.parentTaskId,
          status: tasks.status,
          priority: tasks.priority,
          tags: tasks.tags,
        })
        .from(tasks)
        .where(and(eq(tasks.userId, userId), inArray(tasks.id, input.ids)))
        .for('update');
      const byId = new Map(owned.map((t) => [t.id, t]));
      const outcome: BulkOutcome = {
        succeeded: [],
        failed: input.ids
          .filter((id) => !byId.has(id))
          .map((id) => ({ id, message: 'Task not found or not yours' })),
        changed: [],
        removedDependencies: [],
      };
      // In the order they were sent.
      const mine = input.ids.flatMap((id) => byId.get(id) ?? []);
      if (mine.length === 0) return outcome;
      const now = new Date();

      switch (input.op) {
        case 'complete':
        case 'reopen': {
          const status: TaskStatus = input.op === 'complete' ? 'done' : 'todo';
          for (const t of mine) {
            outcome.succeeded.push(t.id);
            const write = input.op === 'complete' ? t.status !== 'done' : isClosedStatus(t.status);
            if (!write) continue;
            // One row at a time, so each lands at the end of its new column in turn.
            await tx
              .update(tasks)
              .set({
                status,
                completedAt: input.op === 'complete' ? now : null,
                position: movedPosition(status),
                updatedAt: now,
              })
              .where(eq(tasks.id, t.id));
            outcome.changed.push({ id: t.id, before: t });
          }
          return outcome;
        }

        case 'delete': {
          // Subtasks cascade; time entries keep their time with taskId null;
          // dependencies on these tasks go too (FK cascade).
          await tx.delete(tasks).where(
            and(
              eq(tasks.userId, userId),
              inArray(
                tasks.id,
                mine.map((t) => t.id),
              ),
            ),
          );
          outcome.succeeded.push(...mine.map((t) => t.id));
          return outcome;
        }

        case 'set-priority': {
          const ids = mine.map((t) => t.id);
          const written = await tx
            .update(tasks)
            .set({ priority: input.priority, updatedAt: now })
            .where(and(inArray(tasks.id, ids), ne(tasks.priority, input.priority)))
            .returning({ id: tasks.id });
          outcome.succeeded.push(...ids);
          for (const { id } of written) {
            const before = byId.get(id);
            if (before) outcome.changed.push({ id, before });
          }
          return outcome;
        }

        case 'add-tags': {
          for (const t of mine) {
            const before = t.tags ?? [];
            const merged = [...new Set([...before, ...input.tags])];
            if (merged.length > TASK_TAGS_MAX) {
              outcome.failed.push({
                id: t.id,
                message: `A task can have at most ${String(TASK_TAGS_MAX)} tags`,
              });
              continue;
            }
            outcome.succeeded.push(t.id);
            if (merged.length === before.length) continue; // had them all already
            await tx.update(tasks).set({ tags: merged, updatedAt: now }).where(eq(tasks.id, t.id));
            outcome.changed.push({ id: t.id, before: t, tags: merged });
          }
          return outcome;
        }

        case 'move':
          return this.bulkMove(tx, userId, input.projectId, mine, outcome, now);
      }
    });
  }

  /**
   * Moves tasks to `projectId` (already checked to be the caller's). A task
   * takes its subtasks along; a subtask on its own can't leave its parent's
   * project. Linked time entries follow, each task goes to the end of its
   * column there, and its Google Tasks link is dropped so the next push
   * creates it in the new project's list. Dependencies that now join two
   * projects are removed (they must stay within one); ones between tasks
   * that ended up together are kept.
   */
  private async bulkMove(
    tx: Tx,
    userId: string,
    projectId: string,
    mine: BulkRow[],
    outcome: BulkOutcome,
    now: Date,
  ): Promise<BulkOutcome> {
    const selected = new Set(mine.map((t) => t.id));
    const roots: BulkRow[] = [];
    for (const t of mine) {
      if (t.projectId === projectId) {
        outcome.succeeded.push(t.id); // already there
      } else if (t.parentTaskId && !selected.has(t.parentTaskId)) {
        outcome.failed.push({
          id: t.id,
          message: 'A subtask moves with its parent: move the parent task instead',
        });
      } else {
        outcome.succeeded.push(t.id);
        if (!t.parentTaskId) roots.push(t);
      }
    }
    if (roots.length === 0) return outcome;

    // The roots and all their subtasks, selected or not.
    const moving = await tx
      .select({
        id: tasks.id,
        projectId: tasks.projectId,
        status: tasks.status,
        priority: tasks.priority,
        tags: tasks.tags,
      })
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, userId),
          or(
            inArray(
              tasks.id,
              roots.map((t) => t.id),
            ),
            inArray(
              tasks.parentTaskId,
              roots.map((t) => t.id),
            ),
          ),
        ),
      )
      .for('update');
    const ids = moving.map((t) => t.id);

    for (const t of moving) {
      await tx
        .update(tasks)
        .set({
          projectId,
          position: appendPosition(sql`${projectId}`, t.status),
          googleTaskId: null,
          updatedAt: now,
        })
        .where(eq(tasks.id, t.id));
    }
    await tx
      .update(timeEntries)
      .set({ projectId, updatedAt: now })
      .where(and(eq(timeEntries.userId, userId), inArray(timeEntries.taskId, ids)));
    const removed = await tx
      .delete(taskDependencies)
      .where(
        and(
          or(inArray(taskDependencies.taskId, ids), inArray(taskDependencies.dependsOnTaskId, ids)),
          sql`(select t.project_id from tasks t where t.id = ${taskDependencies.taskId})
            <> (select t.project_id from tasks t where t.id = ${taskDependencies.dependsOnTaskId})`,
        ),
      )
      .returning({
        taskId: taskDependencies.taskId,
        dependsOnTaskId: taskDependencies.dependsOnTaskId,
      });
    if (removed.length > 0) {
      // Titles for the activity feed ("No longer blocked by …").
      const titles = new Map(
        (
          await tx
            .select({ id: tasks.id, title: tasks.title })
            .from(tasks)
            .where(
              inArray(
                tasks.id,
                removed.map((r) => r.dependsOnTaskId),
              ),
            )
        ).map((r) => [r.id, r.title]),
      );
      outcome.removedDependencies = removed.map((r) => ({
        ...r,
        dependsOnTitle: titles.get(r.dependsOnTaskId) ?? null,
      }));
    }
    outcome.changed.push(...moving.map((t) => ({ id: t.id, before: t })));
    return outcome;
  }
}

/** A task cannot have more tags than this (zCreateTaskInput's limit). */
const TASK_TAGS_MAX = 20;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

interface BulkRow {
  id: string;
  projectId: string;
  parentTaskId: string | null;
  status: TaskStatus;
}

/** A task's values before a bulk write. */
export interface BulkBefore {
  projectId: string;
  status: TaskStatus;
  priority: TaskPriority;
  tags: string[] | null;
}

export interface BulkChange {
  id: string;
  before: BulkBefore;
  /** add-tags: the tags now. */
  tags?: string[];
}

export interface BulkOutcome {
  succeeded: string[];
  failed: { id: string; message: string }[];
  /** Tasks written (moved ones include subtasks that came along). */
  changed: BulkChange[];
  /** move: dependencies removed because they would now join two projects. */
  removedDependencies: { taskId: string; dependsOnTaskId: string; dependsOnTitle: string | null }[];
}

function isClosedStatus(status: TaskStatus): boolean {
  return CLOSED_STATUSES.includes(status);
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

/** Text matched literally inside a Postgres regex. */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, (c) => `\\${c}`);
}
