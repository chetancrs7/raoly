import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ApiError, TaskDependenciesResponse } from '@pm/shared';

import { AuditService, dependencyAuditId } from '../audit';
import { TaskActivityService } from '../task-activity';
import { TaskDependenciesRepository } from './task-dependencies.repository';
import { TasksService } from './tasks.service';

/**
 * "Blocked by" links between tasks of one project. Being blocked this way is
 * computed (`blockedByCount`) and separate from `status: 'blocked'`; nothing
 * here changes a task's status or stops it being completed.
 */
@Injectable()
export class TaskDependenciesService {
  constructor(
    private readonly repo: TaskDependenciesRepository,
    private readonly tasks: TasksService,
    private readonly activity: TaskActivityService,
    private readonly audit: AuditService,
  ) {}

  /** 404 unless the task is the caller's. */
  async listForTask(userId: string, taskId: string): Promise<TaskDependenciesResponse> {
    await this.tasks.get(userId, taskId);
    const [blockedBy, blocking] = await Promise.all([
      this.repo.listBlockers(userId, taskId),
      this.repo.listBlocking(userId, taskId),
    ]);
    return { taskId, blockedBy, blocking };
  }

  /**
   * - 400: a task can't depend on itself (caught before any query)
   * - 404: either task isn't the caller's (each is checked on its own)
   * - 409: different projects, the link exists already, or it would close a cycle
   */
  async addDependency(userId: string, taskId: string, dependsOnTaskId: string): Promise<void> {
    if (taskId === dependsOnTaskId) {
      throw new BadRequestException({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'A task cannot depend on itself',
          details: { dependsOnTaskId: ['Pick a different task'] },
        },
      } satisfies ApiError);
    }

    const [task, blocker] = await Promise.all([
      this.tasks.get(userId, taskId),
      this.tasks.get(userId, dependsOnTaskId),
    ]);
    if (task.projectId !== blocker.projectId) {
      throw conflict(
        'Dependencies must be within the same project',
        'Task is in a different project',
      );
    }

    // The new row is task → blocker; it closes a loop if blocker → … → task exists.
    const outcome = await this.repo.add(task.projectId, taskId, dependsOnTaskId);
    if (outcome === 'cycle') {
      throw conflict(
        'Adding this dependency would create a cycle',
        'Would create a circular dependency',
      );
    }
    if (outcome === 'duplicate') {
      throw conflict('Dependency already exists', 'This task already blocks it');
    }
    this.activity.record({
      userId,
      taskId,
      kind: 'dependency_added',
      payload: { dependsOnTaskId, dependsOnTitle: blocker.title },
    });
    this.audit.record({
      userId,
      entity: 'task_dependency',
      entityId: dependencyAuditId(taskId, dependsOnTaskId),
      action: 'create',
      before: null,
      after: { taskId, taskTitle: task.title, dependsOnTaskId, dependsOnTitle: blocker.title },
      context: { primaryLabel: task.title, secondaryLabel: `blocked by ${blocker.title}` },
    });
  }

  /** 404 if the task isn't the caller's, or the link doesn't exist. */
  async removeDependency(userId: string, taskId: string, dependsOnTaskId: string): Promise<void> {
    const task = await this.tasks.get(userId, taskId);
    // The blocker's title now, before the link goes (it may be gone itself).
    const blocker = await this.tasks.get(userId, dependsOnTaskId).catch(() => null);
    if (!(await this.repo.remove(taskId, dependsOnTaskId))) {
      throw new NotFoundException({
        error: { code: 'NOT_FOUND', message: 'Dependency not found' },
      } satisfies ApiError);
    }
    this.activity.record({
      userId,
      taskId,
      kind: 'dependency_removed',
      payload: { dependsOnTaskId, dependsOnTitle: blocker?.title ?? null },
    });
    const link = {
      taskId,
      taskTitle: task.title,
      dependsOnTaskId,
      dependsOnTitle: blocker?.title ?? null,
    };
    this.audit.record({
      userId,
      entity: 'task_dependency',
      entityId: dependencyAuditId(taskId, dependsOnTaskId),
      action: 'delete',
      before: link,
      after: null,
      context: {
        primaryLabel: task.title,
        secondaryLabel: `no longer blocked by ${blocker?.title ?? 'a deleted task'}`,
      },
    });
  }
}

function conflict(message: string, detail: string): ConflictException {
  return new ConflictException({
    error: { code: 'CONFLICT', message, details: { dependsOnTaskId: [detail] } },
  } satisfies ApiError);
}
