import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { TaskEvents, type TaskSaved } from '../tasks';
import { googleErrorMessage } from './google-tasks.client';
import {
  SYNC_ALL_PATTERN,
  SYNC_ALL_SCHEDULER_ID,
  SYNC_ALL_USERS_JOB,
  SYNC_TASK_JOB,
  type SyncTaskJobData,
  TASK_SYNC_QUEUE,
} from './task-sync.queue';
import { TaskSyncService } from './task-sync.service';

/** Wait a moment after a save, so a burst of edits mostly lands in one push. */
const PUSH_DELAY_MS = 1500;

/**
 * Feeds the queue:
 * - every task save queues a push for that task ("pushed on save");
 * - a job scheduler queues the all-users sync every 30 minutes, the safety
 *   net for pushes that failed or happened while Google was unreachable.
 *
 * `upsertJobScheduler` with a fixed id is idempotent: restarting the API
 * replaces the schedule instead of adding another.
 */
@Injectable()
export class TaskSyncScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TaskSyncScheduler.name);
  private unsubscribe?: () => void;

  constructor(
    @InjectQueue(TASK_SYNC_QUEUE) private readonly queue: Queue,
    private readonly events: TaskEvents,
    private readonly sync: TaskSyncService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.unsubscribe = this.events.onSaved((e) => {
      void this.queuePush(e);
    });
    await this.queue.upsertJobScheduler(
      SYNC_ALL_SCHEDULER_ID,
      { pattern: SYNC_ALL_PATTERN },
      { name: SYNC_ALL_USERS_JOB, opts: { removeOnComplete: 100, removeOnFail: 50 } },
    );
    this.logger.log('Scheduled Google Tasks sync (every 30 minutes)');
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
  }

  /** Never throws: a save must succeed even when Redis or Google don't. */
  private async queuePush({ userId, taskId }: TaskSaved): Promise<void> {
    try {
      if (await this.sync.notReady(userId)) return;
      await this.queue.add(SYNC_TASK_JOB, { userId, taskId } satisfies SyncTaskJobData, {
        delay: PUSH_DELAY_MS,
        attempts: 4,
        backoff: { type: 'exponential', delay: 30_000 },
        removeOnComplete: 200,
        removeOnFail: 100,
      });
    } catch (err) {
      this.logger.warn(
        `Couldn’t queue a Google Tasks push for ${taskId}: ${googleErrorMessage(err)}`,
      );
    }
  }
}
