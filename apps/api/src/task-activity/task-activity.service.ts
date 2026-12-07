import { Injectable, Logger } from '@nestjs/common';
import type { TaskActivity, TaskActivityKind } from '@pm/shared';

import { TaskActivityRepository } from './task-activity.repository';
import type { TimelineCursor } from './timeline-cursor';

export interface ActivityEntry {
  taskId: string;
  userId: string;
  kind: TaskActivityKind;
  payload?: Record<string, unknown>;
}

/**
 * Writes the task timeline's activity. Callers record after their change
 * has been saved; a failed write is logged and dropped, never failing the
 * change itself (the activity is a feed, not a record of truth).
 */
@Injectable()
export class TaskActivityService {
  private readonly logger = new Logger(TaskActivityService.name);

  constructor(private readonly repo: TaskActivityRepository) {}

  record(entry: ActivityEntry): void {
    this.repo.record({ ...entry, payload: entry.payload ?? {} }).catch((err: unknown) => {
      this.logger.warn(
        `Couldn’t record ${entry.kind} for task ${entry.taskId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  listForTask(
    taskId: string,
    cursor: TimelineCursor | null,
    limit: number,
  ): Promise<TaskActivity[]> {
    return this.repo.listForTask(taskId, cursor, limit);
  }
}
