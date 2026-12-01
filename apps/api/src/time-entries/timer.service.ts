import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  ApiError,
  StartTimerInput,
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
   * Takes the timer out of Redis atomically, then saves the entry. If saving
   * fails the timer is put back, so a failed stop never loses tracked time.
   */
  async stop(userId: string): Promise<TimeEntry> {
    const timer = await this.repo.take(userId);
    if (!timer) {
      throw new NotFoundException({
        error: { code: 'NOT_FOUND', message: 'No active timer' },
      } satisfies ApiError);
    }

    try {
      return await this.entries.create(userId, {
        mode: timer.mode,
        projectId: timer.projectId,
        // The task may have been deleted while the timer ran: keep the time,
        // log it to the project.
        taskId: (await this.taskStillExists(userId, timer.taskId)) ?? undefined,
        description: timer.description ?? undefined,
        startedAt: timer.startedAt,
        endedAt: new Date().toISOString(),
        isBillable: true,
      });
    } catch (err) {
      await this.repo.restore(userId, timer);
      throw err;
    }
  }

  private async taskStillExists(userId: string, taskId: string | null): Promise<string | null> {
    if (!taskId) return null;
    try {
      await this.tasks.get(userId, taskId);
      return taskId;
    } catch (err) {
      if (err instanceof NotFoundException) return null;
      throw err;
    }
  }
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
