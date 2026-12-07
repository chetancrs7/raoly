import { Injectable } from '@nestjs/common';
import { and, db, desc, eq, taskComments } from '@pm/db';
import type { TaskComment } from '@pm/shared';

import { olderThan, type TimelineCursor } from '../task-activity';

type Row = typeof taskComments.$inferSelect;

/** Comment queries. Task ownership is checked by the service first. */
@Injectable()
export class TaskCommentsRepository {
  async create(taskId: string, userId: string, body: string): Promise<TaskComment> {
    // One timestamp for both, so "edited" is exactly updatedAt ≠ createdAt.
    const now = new Date();
    const row = (
      await db
        .insert(taskComments)
        .values({ taskId, userId, body, createdAt: now, updatedAt: now })
        .returning()
    ).at(0);
    if (!row) throw new Error('Comment insert returned no row');
    return toComment(row);
  }

  /** The caller's own comment on this task, or null. */
  async findOwn(userId: string, taskId: string, id: string): Promise<TaskComment | null> {
    const row = (
      await db
        .select()
        .from(taskComments)
        .where(
          and(
            eq(taskComments.id, id),
            eq(taskComments.taskId, taskId),
            eq(taskComments.userId, userId),
          ),
        )
        .limit(1)
    ).at(0);
    return row ? toComment(row) : null;
  }

  async update(userId: string, id: string, body: string): Promise<TaskComment | null> {
    const row = (
      await db
        .update(taskComments)
        .set({ body, updatedAt: new Date() })
        .where(and(eq(taskComments.id, id), eq(taskComments.userId, userId)))
        .returning()
    ).at(0);
    return row ? toComment(row) : null;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const rows = await db
      .delete(taskComments)
      .where(and(eq(taskComments.id, id), eq(taskComments.userId, userId)))
      .returning({ id: taskComments.id });
    return rows.length > 0;
  }

  /** A task's comments, newest first, after `cursor`. */
  async listForTask(
    taskId: string,
    cursor: TimelineCursor | null,
    limit: number,
  ): Promise<TaskComment[]> {
    const rows = await db
      .select()
      .from(taskComments)
      .where(
        and(
          eq(taskComments.taskId, taskId),
          olderThan(taskComments.createdAt, taskComments.id, cursor),
        ),
      )
      .orderBy(desc(taskComments.createdAt), desc(taskComments.id))
      .limit(limit);
    return rows.map(toComment);
  }
}

function toComment(r: Row): TaskComment {
  return {
    id: r.id,
    taskId: r.taskId,
    userId: r.userId,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}
