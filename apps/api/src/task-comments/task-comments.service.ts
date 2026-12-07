import { Injectable, NotFoundException } from '@nestjs/common';
import type { ApiError, TaskComment, TaskTimeline, TimelineItem } from '@pm/shared';

import { decodeCursor, encodeCursor, newestFirst, TaskActivityService } from '../task-activity';
import { TasksService } from '../tasks';
import { TaskCommentsRepository } from './task-comments.repository';

/**
 * Comments on a task and its timeline. Every call checks the task is the
 * caller's (404 otherwise); a comment that isn't theirs is a 404 as well,
 * never a 403, so nothing reveals that it exists.
 */
@Injectable()
export class TaskCommentsService {
  constructor(
    private readonly repo: TaskCommentsRepository,
    private readonly tasks: TasksService,
    private readonly activity: TaskActivityService,
  ) {}

  async create(userId: string, taskId: string, body: string): Promise<TaskComment> {
    await this.tasks.get(userId, taskId);
    return this.repo.create(taskId, userId, body);
  }

  async update(
    userId: string,
    taskId: string,
    commentId: string,
    body: string,
  ): Promise<TaskComment> {
    await this.tasks.get(userId, taskId);
    const existing = await this.repo.findOwn(userId, taskId, commentId);
    if (!existing) throw notFound();
    if (existing.body === body) return existing; // nothing changed: not "edited"
    return (await this.repo.update(userId, commentId, body)) ?? throwNotFound();
  }

  async delete(userId: string, taskId: string, commentId: string): Promise<void> {
    await this.tasks.get(userId, taskId);
    if (!(await this.repo.findOwn(userId, taskId, commentId))) throw notFound();
    if (!(await this.repo.delete(userId, commentId))) throw notFound();
  }

  /**
   * Comments and activity merged, newest first, `limit` at a time. Each
   * source is read one past the limit after the cursor, so the merged page
   * is exact and we know whether anything older is left.
   */
  async timeline(
    userId: string,
    taskId: string,
    before: string | undefined,
    limit: number,
  ): Promise<TaskTimeline> {
    await this.tasks.get(userId, taskId);
    const cursor = decodeCursor(before);
    const [comments, activity] = await Promise.all([
      this.repo.listForTask(taskId, cursor, limit + 1),
      this.activity.listForTask(taskId, cursor, limit + 1),
    ]);
    const merged: TimelineItem[] = [
      ...comments.map((comment) => ({
        kind: 'comment' as const,
        id: comment.id,
        createdAt: comment.createdAt,
        comment,
      })),
      ...activity.map((a) => ({
        kind: 'activity' as const,
        id: a.id,
        createdAt: a.createdAt,
        activity: a,
      })),
    ].sort(newestFirst);
    const items = merged.slice(0, limit);
    const last = items.at(-1);
    return { items, nextCursor: merged.length > limit && last ? encodeCursor(last) : null };
  }
}

function notFound(): NotFoundException {
  return new NotFoundException({
    error: { code: 'NOT_FOUND', message: 'Comment not found' },
  } satisfies ApiError);
}

function throwNotFound(): never {
  throw notFound();
}
