import { Injectable } from '@nestjs/common';
import { and, asc, count, db, eq, inArray, notInArray, sql, taskDependencies, tasks } from '@pm/db';
import type { TaskDepSummary, TaskStatus } from '@pm/shared';

/** A blocker that's done or cancelled no longer blocks. */
const CLOSED: TaskStatus[] = ['done', 'cancelled'];

/** Longest chain the cycle check follows; real chains are a handful deep. */
export const MAX_DEPENDENCY_DEPTH = 100;

const summary = {
  id: tasks.id,
  title: tasks.title,
  status: tasks.status,
  priority: tasks.priority,
  projectId: tasks.projectId,
};

// Open blockers first (in the list's status order), then by title.
const summaryOrder = [
  asc(sql`case ${tasks.status}
    when 'in_progress' then 0 when 'todo' then 1 when 'blocked' then 2
    when 'done' then 3 else 4 end`),
  asc(tasks.title),
];

export type AddDependencyOutcome = 'added' | 'duplicate' | 'cycle';

/**
 * Queries for `task_dependencies`. Rows link two tasks of one user, so the
 * reads join `tasks` and filter on `userId`; ownership of the task asked
 * about is checked by the service first.
 */
@Injectable()
export class TaskDependenciesRepository {
  /** The tasks `taskId` waits for. */
  async listBlockers(userId: string, taskId: string): Promise<TaskDepSummary[]> {
    return db
      .select(summary)
      .from(taskDependencies)
      .innerJoin(tasks, eq(tasks.id, taskDependencies.dependsOnTaskId))
      .where(and(eq(taskDependencies.taskId, taskId), eq(tasks.userId, userId)))
      .orderBy(...summaryOrder);
  }

  /** The tasks waiting for `taskId`. */
  async listBlocking(userId: string, taskId: string): Promise<TaskDepSummary[]> {
    return db
      .select(summary)
      .from(taskDependencies)
      .innerJoin(tasks, eq(tasks.id, taskDependencies.taskId))
      .where(and(eq(taskDependencies.dependsOnTaskId, taskId), eq(tasks.userId, userId)))
      .orderBy(...summaryOrder);
  }

  /**
   * Adds "`taskId` is blocked by `dependsOnTaskId`" unless it already exists
   * or would close a cycle. The check and the insert run in one transaction
   * holding a per-project lock, so two adds racing in opposite directions
   * can't both pass the check.
   */
  async add(
    projectId: string,
    taskId: string,
    dependsOnTaskId: string,
  ): Promise<AddDependencyOutcome> {
    return db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`task-deps:${projectId}`}))`);
      if (await this.wouldCreateCycle(dependsOnTaskId, taskId, tx)) return 'cycle';
      const inserted = await tx
        .insert(taskDependencies)
        .values({ taskId, dependsOnTaskId })
        .onConflictDoNothing()
        .returning({ id: taskDependencies.id });
      return inserted.length > 0 ? 'added' : 'duplicate';
    });
  }

  async remove(taskId: string, dependsOnTaskId: string): Promise<boolean> {
    const rows = await db
      .delete(taskDependencies)
      .where(
        and(
          eq(taskDependencies.taskId, taskId),
          eq(taskDependencies.dependsOnTaskId, dependsOnTaskId),
        ),
      )
      .returning({ id: taskDependencies.id });
    return rows.length > 0;
  }

  /**
   * Whether `targetTaskId` is reachable from `startTaskId` by following
   * "depends on" edges. Adding "target depends on start" then closes a loop,
   * so the service asks `wouldCreateCycle(dependsOnTaskId, taskId)`.
   *
   * One recursive query walks the graph; the depth cap ends the walk on bad
   * data (UNION alone would stop repeating rows, but depth makes each row new).
   */
  async wouldCreateCycle(
    startTaskId: string,
    targetTaskId: string,
    tx: Pick<typeof db, 'execute'> = db,
  ): Promise<boolean> {
    if (startTaskId === targetTaskId) return true;
    const result = await tx.execute<{ found: number }>(sql`
      with recursive reach(id, depth) as (
        select depends_on_task_id, 1 from task_dependencies where task_id = ${startTaskId}
        union
        select d.depends_on_task_id, r.depth + 1
          from task_dependencies d join reach r on d.task_id = r.id
          where r.depth < ${MAX_DEPENDENCY_DEPTH}
      )
      select 1 as found from reach where id = ${targetTaskId} limit 1`);
    return result.length > 0;
  }

  /**
   * Open blockers per task, for a page of tasks in one grouped query. Tasks
   * with none are left out of the map.
   */
  async countsByTaskId(taskIds: string[]): Promise<Map<string, number>> {
    if (taskIds.length === 0) return new Map();
    const rows = await db
      .select({ taskId: taskDependencies.taskId, count: count() })
      .from(taskDependencies)
      .innerJoin(tasks, eq(tasks.id, taskDependencies.dependsOnTaskId))
      .where(and(inArray(taskDependencies.taskId, taskIds), notInArray(tasks.status, CLOSED)))
      .groupBy(taskDependencies.taskId);
    return new Map(rows.map((r) => [r.taskId, r.count]));
  }
}
