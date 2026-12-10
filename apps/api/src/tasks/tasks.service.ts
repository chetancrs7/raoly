import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ApiError,
  BulkTaskInput,
  BulkTaskResult,
  CreateTaskInput,
  LinkedTask,
  ReorderTasksInput,
  ReorderTasksResult,
  SearchTaskResult,
  Task,
  TaskFilter,
  TaskList,
  TaskTree,
  TaskTreeNode,
  UpdateTaskInput,
} from '@pm/shared';

import { AuditService } from '../audit';
import { ProjectsService } from '../projects';
import {
  type ActivityChange,
  diffTask,
  priorityChange,
  statusChange,
  tagsChange,
  TaskActivityService,
} from '../task-activity';
import { TaskEvents } from './task-events';
import { type CompletedAtChange, TasksRepository } from './tasks.repository';

@Injectable()
export class TasksService {
  constructor(
    private readonly repo: TasksRepository,
    private readonly projects: ProjectsService,
    private readonly events: TaskEvents,
    private readonly activity: TaskActivityService,
    private readonly audit: AuditService,
  ) {}

  async list(
    userId: string,
    filter: TaskFilter,
    page: number,
    pageSize: number,
  ): Promise<TaskList> {
    const { items, total } = await this.repo.list(userId, filter, page, pageSize);
    return { items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  }

  /** 404 for both "missing" and "another user's" — never reveal that it exists. */
  async get(userId: string, taskId: string): Promise<Task> {
    return orNotFound(await this.repo.findById(userId, taskId));
  }

  /**
   * The project must be the caller's (404 otherwise, from ProjectsService).
   * A parent must exist, be in the same project, and be top-level: nesting
   * stops at task → subtask. Parent problems are 409s — the request is well
   * formed but conflicts with existing data.
   */
  async create(userId: string, input: CreateTaskInput): Promise<Task> {
    const project = await this.projects.get(userId, input.projectId);

    if (input.parentTaskId) {
      const parent = await this.repo.findById(userId, input.parentTaskId);
      if (!parent) {
        throw conflict('Parent task does not exist', 'parentTaskId', 'Parent task not found');
      }
      if (parent.projectId !== project.id) {
        throw conflict(
          'Parent task belongs to a different project',
          'parentTaskId',
          'Parent task must be in the same project',
        );
      }
      if (parent.parentTaskId !== null) {
        throw conflict(
          'Only two levels of nesting are allowed (task → subtask)',
          'parentTaskId',
          'Cannot nest a subtask under another subtask',
        );
      }
    }

    const task = await this.repo.create(userId, input);
    this.record(userId, task.id, [{ kind: 'created' }]);
    this.auditTask(userId, 'create', null, task, project.name);
    return this.saved(userId, task);
  }

  async update(userId: string, taskId: string, input: UpdateTaskInput): Promise<Task> {
    const { completedAt: requested, ...fields } = input;
    const before = await this.get(userId, taskId);
    const completedAt = await this.resolveCompletedAt(userId, taskId, input.status, requested);
    const task = orNotFound(await this.repo.update(userId, taskId, { ...fields, completedAt }));
    this.record(userId, taskId, diffTask(before, task));
    void this.auditTaskLookup(userId, 'update', before, task);
    return this.saved(userId, task);
  }

  /** Idempotent: completing a done task returns it unchanged. */
  async complete(userId: string, taskId: string): Promise<Task> {
    const before = await this.get(userId, taskId);
    const task = await this.repo.complete(userId, taskId);
    if (!task) return before;
    this.record(userId, taskId, [{ kind: 'completed' }]);
    void this.auditTaskLookup(userId, 'update', before, task);
    return this.saved(userId, task);
  }

  /** Idempotent: reopening an open task returns it unchanged. */
  async reopen(userId: string, taskId: string): Promise<Task> {
    const before = await this.get(userId, taskId);
    const task = await this.repo.reopen(userId, taskId);
    if (!task) return before;
    this.record(userId, taskId, [{ kind: 'reopened' }]);
    void this.auditTaskLookup(userId, 'update', before, task);
    return this.saved(userId, task);
  }

  /**
   * A board drag: the project's column in its new order. 404 if the project
   * isn't yours. Tasks that changed column are announced like any save
   * (Google Tasks mirrors status).
   */
  async reorder(userId: string, input: ReorderTasksInput): Promise<ReorderTasksResult> {
    const project = await this.projects.get(userId, input.projectId);
    const beforeById = new Map(
      (await this.repo.findManyWithSubtasks(userId, input.orderedIds)).map((t) => [t.id, t]),
    );
    const { updated, statusChanged } = await this.repo.reorder(
      userId,
      input.projectId,
      input.status,
      input.orderedIds,
    );
    for (const { id, from } of statusChanged) {
      this.record(userId, id, [statusChange(from, input.status)]);
      this.events.saved({ userId, taskId: id });
    }
    // The audit log has the column changes; a new position alone is just order.
    const afterRows = await this.repo.findManyWithSubtasks(
      userId,
      statusChanged.map((c) => c.id),
    );
    for (const after of afterRows) {
      const before = beforeById.get(after.id);
      if (before && statusChanged.some((c) => c.id === after.id)) {
        this.auditTask(userId, 'update', before, after, project.name);
      }
    }
    return { updated };
  }

  async delete(userId: string, taskId: string): Promise<void> {
    const before = await this.repo.findById(userId, taskId);
    if (!before || !(await this.repo.delete(userId, taskId))) throw notFound();
    void this.auditTaskLookup(userId, 'delete', before, null);
  }

  /**
   * One operation on many tasks, reported per task: ids that aren't yours
   * fail, the rest succeed (already-done tasks count as completed). A move's
   * target project must be yours (404 otherwise, before anything changes).
   * Tasks actually written are announced like single saves.
   */
  async bulk(userId: string, input: BulkTaskInput): Promise<BulkTaskResult> {
    const target = input.op === 'move' ? await this.projects.get(userId, input.projectId) : null;
    // Full snapshots for the audit log: one row per task written, never one per batch.
    const beforeRows = await this.repo.findManyWithSubtasks(userId, input.ids);
    const { succeeded, failed, changed, removedDependencies } = await this.repo.bulkUpdate(
      userId,
      input,
    );
    // Project names as they are now, for "Moved from A to B".
    const projectNames = new Map<string, string | null>();
    if (target) {
      const from = new Set(changed.map((c) => c.before.projectId));
      for (const projectId of from) {
        const project = await this.projects.get(userId, projectId).catch(() => null);
        projectNames.set(projectId, project?.name ?? null);
      }
    }
    for (const { id, before, tags } of changed) {
      let change: ActivityChange | null = null;
      switch (input.op) {
        case 'complete':
          change = { kind: 'completed' };
          break;
        case 'reopen':
          change = statusChange(before.status, 'todo');
          break;
        case 'set-priority':
          change = priorityChange(before.priority, input.priority);
          break;
        case 'add-tags':
          change = tagsChange(before.tags, tags ?? before.tags);
          break;
        case 'move':
          if (target && before.projectId !== target.id) {
            change = {
              kind: 'project_changed',
              payload: {
                from: before.projectId,
                to: target.id,
                fromLabel: projectNames.get(before.projectId) ?? null,
                toLabel: target.name,
              },
            };
          }
          break;
        case 'delete':
          break;
      }
      this.record(userId, id, [change]);
      this.events.saved({ userId, taskId: id });
    }
    for (const dep of removedDependencies) {
      this.record(userId, dep.taskId, [
        {
          kind: 'dependency_removed',
          payload: { dependsOnTaskId: dep.dependsOnTaskId, dependsOnTitle: dep.dependsOnTitle },
        },
      ]);
    }
    void this.auditBulk(
      userId,
      input,
      beforeRows,
      succeeded,
      changed.map((c) => c.id),
    );
    return { op: input.op, succeeded, failed, total: input.ids.length };
  }

  /**
   * Audit rows for a bulk op: each deleted task, or each task written with
   * its real before and after. Never throws.
   */
  private async auditBulk(
    userId: string,
    input: BulkTaskInput,
    beforeRows: Task[],
    succeeded: string[],
    changedIds: string[],
  ): Promise<void> {
    try {
      const beforeById = new Map(beforeRows.map((t) => [t.id, t]));
      const names = await this.projectNames(userId, [
        ...beforeRows.map((t) => t.projectId),
        ...(input.op === 'move' ? [input.projectId] : []),
      ]);
      if (input.op === 'delete') {
        for (const id of succeeded) {
          const before = beforeById.get(id);
          if (before) this.auditTask(userId, 'delete', before, null, names.get(before.projectId));
        }
        return;
      }
      for (const after of await this.repo.findManyWithSubtasks(userId, changedIds)) {
        const before = beforeById.get(after.id);
        if (!changedIds.includes(after.id) || !before) continue;
        this.auditTask(userId, 'update', before, after, names.get(after.projectId));
      }
    } catch {
      // The audit log is best-effort; the bulk op already succeeded.
    }
  }

  private async projectNames(userId: string, ids: string[]): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    for (const id of new Set(ids)) {
      const project = await this.projects.get(userId, id).catch(() => null);
      if (project) names.set(id, project.name);
    }
    return names;
  }

  /** An audit row for a task, labelled with its title and project. */
  private auditTask(
    userId: string,
    action: 'create' | 'update' | 'delete',
    before: Task | null,
    after: Task | null,
    projectName: string | null | undefined,
  ): void {
    const latest = after ?? before;
    if (!latest) return;
    this.audit.record({
      userId,
      entity: 'task',
      entityId: latest.id,
      action,
      before,
      after,
      context: { primaryLabel: latest.title, secondaryLabel: projectName ?? null },
    });
  }

  /** auditTask, looking the project's name up first. Never throws. */
  private async auditTaskLookup(
    userId: string,
    action: 'create' | 'update' | 'delete',
    before: Task | null,
    after: Task | null,
  ): Promise<void> {
    const latest = after ?? before;
    if (!latest) return;
    const project = await this.projects.get(userId, latest.projectId).catch(() => null);
    this.auditTask(userId, action, before, after, project?.name);
  }

  /** Your tasks whose title or description contains `query`, for the command palette. */
  search(userId: string, query: string, limit: number): Promise<SearchTaskResult[]> {
    return this.repo.search(userId, query, limit);
  }

  /** Your tasks (any project) mentioning a pull request: `#n` or `owner/repo#n`. */
  mentioningPullRequest(userId: string, fullName: string, number: number): Promise<LinkedTask[]> {
    return this.repo.mentioningPullRequest(userId, fullName, number);
  }

  /** Adds what changed to the task's timeline (fire and forget). */
  private record(userId: string, taskId: string, changes: (ActivityChange | null)[]): void {
    for (const c of changes) {
      if (c) this.activity.record({ userId, taskId, kind: c.kind, payload: c.payload });
    }
  }

  /** Tells mirrors (Google Tasks) about a change; unchanged no-ops don't count. */
  private saved(userId: string, task: Task): Task {
    this.events.saved({ userId, taskId: task.id });
    return task;
  }

  /** A project's top-level tasks, each with its subtasks, in list order. */
  async tree(userId: string, projectId: string): Promise<TaskTree> {
    await this.projects.get(userId, projectId); // 404 unless the caller owns it

    const all = await this.repo.findAllByProject(userId, projectId);
    const roots: TaskTreeNode[] = [];
    const byId = new Map<string, TaskTreeNode>();
    for (const task of all) {
      if (task.parentTaskId === null) {
        const node = { ...task, subtasks: [] };
        roots.push(node);
        byId.set(task.id, node);
      }
    }
    for (const task of all) {
      if (task.parentTaskId !== null) byId.get(task.parentTaskId)?.subtasks.push(task);
    }
    return roots;
  }

  /**
   * Keeps "completedAt is set exactly when status is done":
   * - status → done: use the given completedAt, else keep the existing one or stamp now
   * - status → anything else: clear it
   * - completedAt alone: only a done task can be given a (non-null) completion time
   */
  private async resolveCompletedAt(
    userId: string,
    taskId: string,
    status: UpdateTaskInput['status'],
    requested: UpdateTaskInput['completedAt'],
  ): Promise<CompletedAtChange | undefined> {
    if (status !== undefined) {
      if (status === 'done') {
        if (requested === null) throw doneNeedsCompletedAt();
        return requested ? new Date(requested) : 'keepOrNow';
      }
      if (requested) throw onlyDoneHasCompletedAt();
      return null;
    }

    if (requested === undefined) return undefined;
    const current = await this.get(userId, taskId);
    if (current.status !== 'done') throw onlyDoneHasCompletedAt();
    if (requested === null) throw doneNeedsCompletedAt();
    return new Date(requested);
  }
}

function orNotFound(task: Task | null): Task {
  if (!task) throw notFound();
  return task;
}

function notFound(): NotFoundException {
  return new NotFoundException({
    error: { code: 'NOT_FOUND', message: 'Task not found' },
  } satisfies ApiError);
}

function conflict(message: string, field: string, detail: string): ConflictException {
  return new ConflictException({
    error: { code: 'CONFLICT', message, details: { [field]: [detail] } },
  } satisfies ApiError);
}

const onlyDoneHasCompletedAt = () =>
  conflict(
    'Only a done task has a completion time',
    'completedAt',
    'Set status to done, or leave completedAt out',
  );

const doneNeedsCompletedAt = () =>
  conflict(
    'A done task needs a completion time',
    'completedAt',
    'Use POST /tasks/:id/reopen to reopen the task instead',
  );
