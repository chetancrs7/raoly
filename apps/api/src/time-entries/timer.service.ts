import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ApiError,
  StartTimerInput,
  StopTimerInput,
  TimeEntry,
  TimerStartResult,
  TimerStatus,
} from '@pm/shared';

import { TasksService } from '../tasks';
import { TimeEntriesService } from './time-entries.service';
import { type ActiveTimer, TimerRepository } from './timer.repository';

const STOPPED: TimerStatus = {
  running: false,
  mode: null,
  projectId: null,
  taskId: null,
  description: null,
  startedAt: null,
  elapsedSeconds: 0,
};

/**
 * The running timer lives in Redis until it is stopped, which turns it into a
 * time entry whose source is the timer's mode (`timer` or `pomodoro`). One
 * timer per user; starting again returns the one already running, whatever
 * its mode.
 */
@Injectable()
export class TimerService {
  constructor(
    private readonly repo: TimerRepository,
    private readonly entries: TimeEntriesService,
    private readonly tasks: TasksService,
  ) {}

  async current(userId: string): Promise<TimerStatus> {
    const timer = await this.repo.get(userId);
    return timer ? toStatus(timer) : STOPPED;
  }

  /** Idempotent: if a timer is already running it is returned unchanged. */
  async start(userId: string, input: StartTimerInput): Promise<TimerStartResult> {
    await this.entries.assertProjectAndTask(userId, input.projectId, input.taskId);
    const { timer, alreadyRunning } = await this.repo.startIfAbsent(userId, {
      mode: input.mode,
      projectId: input.projectId,
      taskId: input.taskId ?? null,
      description: input.description ?? null,
      startedAt: new Date().toISOString(),
    });
    return { status: toStatus(timer), alreadyRunning };
  }

  /**
   * Ends the timer at `endedAt` (default now) and saves the entry.
   *
   * Peek, validate, then take: a bad `endedAt` is rejected while the timer is
   * still in Redis, so it keeps running. The take is atomic (`GETDEL`), and
   * the end is checked again against the timer actually taken, in case
   * another request stopped and restarted it in between. If anything fails
   * after the take, the timer is put back, so a failed stop never loses time.
   */
  async stop(userId: string, input: StopTimerInput = {}): Promise<TimeEntry> {
    const peeked = await this.repo.get(userId);
    if (!peeked) throw noActiveTimer();
    resolveEnd(peeked, input.endedAt);

    const timer = await this.repo.take(userId);
    if (!timer) throw noActiveTimer();

    try {
      const endedAt = resolveEnd(timer, input.endedAt);
      const task = await this.taskStillExists(userId, timer.taskId);
      return await this.entries.create(userId, {
        mode: timer.mode,
        // The task may have moved to another project while the timer ran
        // (bulk move): log the time where the task is now.
        projectId: task?.projectId ?? timer.projectId,
        // Or been deleted: keep the time, log it to the project.
        taskId: task?.id,
        description: timer.description ?? undefined,
        startedAt: timer.startedAt,
        endedAt,
        isBillable: true,
      });
    } catch (err) {
      await this.repo.restore(userId, timer);
      throw err;
    }
  }

  private async taskStillExists(
    userId: string,
    taskId: string | null,
  ): Promise<{ id: string; projectId: string } | null> {
    if (!taskId) return null;
    try {
      return await this.tasks.get(userId, taskId);
    } catch (err) {
      if (err instanceof NotFoundException) return null;
      throw err;
    }
  }
}

/** How far past the server's clock a client's `endedAt` may be (clock skew). */
const CLOCK_SKEW_GRACE_MS = 30_000;

function noActiveTimer(): NotFoundException {
  return new NotFoundException({
    error: { code: 'NOT_FOUND', message: 'No active timer' },
  } satisfies ApiError);
}

/**
 * The end to save, as ISO: `requested`, or now. 409 if it isn't after the
 * start or is more than the grace in the future; within the grace it is
 * clamped to now, so an entry never ends in the future.
 */
function resolveEnd(timer: ActiveTimer, requested: string | undefined): string {
  const now = Date.now();
  if (requested === undefined) return new Date(now).toISOString();

  const end = new Date(requested).getTime();
  if (end <= new Date(timer.startedAt).getTime()) {
    throw endConflict('endedAt must be after the timer started', 'Must be after startedAt');
  }
  if (end > now + CLOCK_SKEW_GRACE_MS) {
    throw endConflict('endedAt cannot be in the future', 'Must not be in the future');
  }
  return new Date(Math.min(end, now)).toISOString();
}

function endConflict(message: string, detail: string): ConflictException {
  return new ConflictException({
    error: { code: 'CONFLICT', message, details: { endedAt: [detail] } },
  } satisfies ApiError);
}

function toStatus(timer: ActiveTimer): TimerStatus {
  const elapsedMs = Date.now() - new Date(timer.startedAt).getTime();
  return {
    running: true,
    mode: timer.mode,
    projectId: timer.projectId,
    taskId: timer.taskId,
    description: timer.description,
    startedAt: timer.startedAt,
    elapsedSeconds: Math.max(0, Math.floor(elapsedMs / 1000)),
  };
}
