import { Injectable } from '@nestjs/common';
import { and, db, desc, eq, taskActivity } from '@pm/db';
import type { TaskActivity, TaskActivityKind } from '@pm/shared';

import { olderThan, type TimelineCursor } from './timeline-cursor';

@Injectable()
export class TaskActivityRepository {
  async record(entry: {
    taskId: string;
    userId: string;
    kind: TaskActivityKind;
    payload: Record<string, unknown>;
  }): Promise<void> {
    await db.insert(taskActivity).values(entry);
  }

  /** A task's activity, newest first, after `cursor`. Ownership is checked by the caller. */
  async listForTask(
    taskId: string,
    cursor: TimelineCursor | null,
    limit: number,
  ): Promise<TaskActivity[]> {
    const rows = await db
      .select()
      .from(taskActivity)
      .where(
        and(
          eq(taskActivity.taskId, taskId),
          olderThan(taskActivity.createdAt, taskActivity.id, cursor),
        ),
      )
      .orderBy(desc(taskActivity.createdAt), desc(taskActivity.id))
      .limit(limit);
    return rows.map((r) => ({
      id: r.id,
      taskId: r.taskId,
      userId: r.userId,
      kind: r.kind,
      payload: r.payload,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}
