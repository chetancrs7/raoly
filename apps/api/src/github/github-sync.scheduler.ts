import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  GITHUB_SYNC_PATTERN,
  GITHUB_SYNC_QUEUE,
  GITHUB_SYNC_SCHEDULER_ID,
  SYNC_ALL_JOB,
} from './github-sync.queue';

/**
 * Schedules the 30-minute sync of every linked repo. `upsertJobScheduler`
 * with a fixed id is idempotent: restarts never add a second schedule.
 */
@Injectable()
export class GithubSyncScheduler implements OnModuleInit {
  private readonly logger = new Logger(GithubSyncScheduler.name);

  constructor(@InjectQueue(GITHUB_SYNC_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      GITHUB_SYNC_SCHEDULER_ID,
      { pattern: GITHUB_SYNC_PATTERN },
      { name: SYNC_ALL_JOB, opts: { removeOnComplete: 20, removeOnFail: 20 } },
    );
    this.logger.log('Scheduled GitHub sync (every 30 minutes)');
  }
}
