import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ApiError,
  CreateTimeEntryInput,
  TimeEntry,
  TimeEntryFilter,
  TimeEntryList,
  TimeEntrySummary,
  TimeEntrySummaryQuery,
  UpdateTimeEntryInput,
} from '@pm/shared';

import { AuditService } from '../audit';
import { ProjectsService } from '../projects';
import { TasksService } from '../tasks';
import { type EntryPatch, TimeEntriesRepository } from './time-entries.repository';

const MINUTE = 60_000;

/**
 * Business rules for time entries. Every entry stores `startedAt`, `endedAt`
 * and `durationMinutes`, and they always agree: endedAt = startedAt + duration
 * for manual entries, duration = endedAt − startedAt (rounded, at least one
 * minute) for timer and pomodoro entries. Changes are written to the audit
 * log, best-effort.
 */
@Injectable()
export class TimeEntriesService {
  constructor(
    private readonly repo: TimeEntriesRepository,
    private readonly projects: ProjectsService,
    private readonly tasks: TasksService,
    private readonly audit: AuditService,
  ) {}

  async list(
    userId: string,
    filter: TimeEntryFilter,
    page: number,
    pageSize: number,
  ): Promise<TimeEntryList> {
    const { items, total } = await this.repo.list(userId, filter, page, pageSize);
    return { items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  }

  async get(userId: string, id: string): Promise<TimeEntry> {
    const entry = await this.repo.findById(userId, id);
    if (!entry) throw notFound();
    return entry;
  }

  async create(userId: string, input: CreateTimeEntryInput): Promise<TimeEntry> {
    await this.assertProjectAndTask(userId, input.projectId, input.taskId);

    const startedAt = new Date(input.startedAt);
    let endedAt: Date;
    let durationMinutes: number;
    if (input.mode === 'manual') {
      durationMinutes = input.durationMinutes;
      endedAt = new Date(startedAt.getTime() + durationMinutes * MINUTE);
    } else {
      endedAt = new Date(input.endedAt);
      durationMinutes = durationBetween(startedAt, endedAt);
    }

    const entry = await this.repo.create(userId, {
      projectId: input.projectId,
      taskId: input.taskId ?? null,
      description: input.description ?? null,
      startedAt,
      endedAt,
      durationMinutes,
      isBillable: input.isBillable,
      source: input.mode,
    });

    void this.recordAudit(userId, entry.id, 'create', null, entry);
    return entry;
  }

  /**
   * Partial update that keeps start, end and duration consistent:
   *  - durationMinutes → endedAt = start + duration
   *  - endedAt → duration = endedAt − start (409 unless after the start)
   *  - only startedAt → the entry moves, keeping its duration
   */
  async update(userId: string, id: string, input: UpdateTimeEntryInput): Promise<TimeEntry> {
    const before = await this.repo.findById(userId, id);
    if (!before) throw notFound();

    const patch: EntryPatch = {};
    if (input.description !== undefined) patch.description = input.description;
    if (input.isBillable !== undefined) patch.isBillable = input.isBillable;

    const timesChanged =
      input.startedAt !== undefined ||
      input.endedAt !== undefined ||
      input.durationMinutes !== undefined;
    if (timesChanged) {
      const startedAt = new Date(input.startedAt ?? before.startedAt);
      if (input.endedAt !== undefined) {
        const endedAt = new Date(input.endedAt);
        patch.durationMinutes = durationBetween(startedAt, endedAt);
        patch.endedAt = endedAt;
      } else {
        patch.durationMinutes = input.durationMinutes ?? before.durationMinutes;
        patch.endedAt = new Date(startedAt.getTime() + patch.durationMinutes * MINUTE);
      }
      patch.startedAt = startedAt;
    }

    const after = await this.repo.update(userId, id, patch);
    if (!after) throw notFound();

    void this.recordAudit(userId, id, 'update', before, after);
    return after;
  }

  async delete(userId: string, id: string): Promise<void> {
    const deleted = await this.repo.delete(userId, id);
    if (!deleted) throw notFound();

    void this.recordAudit(userId, id, 'delete', deleted, null);
  }

  /**
   * An audit row labelled with the entry's description (else its project)
   * and its project's name, looked up after the change. Never throws.
   */
  private async recordAudit(
    userId: string,
    id: string,
    action: 'create' | 'update' | 'delete',
    before: TimeEntry | null,
    after: TimeEntry | null,
  ): Promise<void> {
    const latest = after ?? before;
    const project = latest
      ? await this.projects.get(userId, latest.projectId).catch(() => null)
      : null;
    this.audit.record({
      userId,
      entity: 'time_entry',
      entityId: id,
      action,
      before,
      after,
      context: {
        primaryLabel: latest?.description || project?.name || 'Time entry',
        secondaryLabel: project?.name ?? null,
      },
    });
  }

  summary(userId: string, query: TimeEntrySummaryQuery): Promise<TimeEntrySummary> {
    return this.repo.summary(userId, query);
  }

  /**
   * 404 unless the project (and the task, if given) belong to the user; 409
   * when the task is in another project. Shared with the timer.
   */
  async assertProjectAndTask(userId: string, projectId: string, taskId?: string): Promise<void> {
    await this.projects.get(userId, projectId);
    if (!taskId) return;
    const task = await this.tasks.get(userId, taskId);
    if (task.projectId !== projectId) {
      throw conflict(
        'Task does not belong to the selected project',
        'taskId',
        'Must be a task of projectId',
      );
    }
  }
}

/** Whole minutes from start to end, at least 1. 409 unless end is after start. */
function durationBetween(startedAt: Date, endedAt: Date): number {
  if (endedAt.getTime() <= startedAt.getTime()) {
    throw conflict('End time must be after start time', 'endedAt', 'Must be after startedAt');
  }
  // A 20-second timer still records 1 minute: durationMinutes is positive.
  return Math.max(1, Math.round((endedAt.getTime() - startedAt.getTime()) / MINUTE));
}

function notFound(): NotFoundException {
  return new NotFoundException({
    error: { code: 'NOT_FOUND', message: 'Time entry not found' },
  } satisfies ApiError);
}

function conflict(message: string, field: string, detail: string): ConflictException {
  return new ConflictException({
    error: { code: 'CONFLICT', message, details: { [field]: [detail] } },
  } satisfies ApiError);
}
