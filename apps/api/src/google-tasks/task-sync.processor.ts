import { Processor, WorkerHost } from '@nestjs/bullmq';
import { HttpException, Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { googleErrorMessage } from './google-tasks.client';
import {
  SYNC_ALL_USERS_JOB,
  SYNC_TASK_JOB,
  type SyncTaskJobData,
  TASK_SYNC_QUEUE,
} from './task-sync.queue';
import { TaskSyncService, usersWithTasksAccess } from './task-sync.service';

/**
 * Runs the queued pushes, one job at a time (syncs are sequential anyway,
 * and Google rate-limits bursts).
 * - sync-task: a save. Skipped if Google was disconnected or the task deleted
 *   since; a Google error throws, so BullMQ retries it with backoff.
 * - sync-all-users: every user with Tasks access, one after another; one
 *   user failing doesn't stop the others.
 */
@Processor(TASK_SYNC_QUEUE, { concurrency: 1 })
export class TaskSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(TaskSyncProcessor.name);

  constructor(private readonly sync: TaskSyncService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === SYNC_TASK_JOB) {
      await this.syncTask(job.data as SyncTaskJobData);
    } else if (job.name === SYNC_ALL_USERS_JOB) {
      await this.syncAllUsers();
    } else {
      this.logger.warn(`Unknown job "${job.name}" ignored`);
    }
  }

  private async syncTask({ userId, taskId }: SyncTaskJobData): Promise<void> {
    if (await this.sync.notReady(userId)) return;
    try {
      await this.sync.syncOne(userId, taskId);
    } catch (err) {
      // 404: deleted since. 403: disconnected or revoked since. Nothing to retry.
      if (err instanceof HttpException && [403, 404].includes(err.getStatus())) return;
      this.logger.warn(`Pushing task ${taskId} failed: ${googleErrorMessage(err)}`);
      throw err;
    }
  }

  private async syncAllUsers(): Promise<void> {
    for (const userId of await usersWithTasksAccess()) {
      try {
        const r = await this.sync.syncAll(userId);
        this.logger.log(
          `Google Tasks sync for ${userId}: ${String(r.created)} created, ${String(r.updated)} updated, ${String(r.failed)} failed`,
        );
      } catch (err) {
        this.logger.warn(`Google Tasks sync for ${userId} failed: ${googleErrorMessage(err)}`);
      }
    }
  }
}
