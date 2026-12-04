import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  PROJECT_HEALTH_PATTERN,
  PROJECT_HEALTH_QUEUE,
  PROJECT_HEALTH_SCHEDULER_ID,
  SNAPSHOT_ALL_JOB,
} from './project-health.queue';

/**
 * Schedules the nightly health snapshot. `upsertJobScheduler` with a fixed
 * id is idempotent: restarts never add a second schedule.
 */
@Injectable()
export class ProjectHealthScheduler implements OnModuleInit {
  private readonly logger = new Logger(ProjectHealthScheduler.name);

  constructor(@InjectQueue(PROJECT_HEALTH_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      PROJECT_HEALTH_SCHEDULER_ID,
      { pattern: PROJECT_HEALTH_PATTERN },
      { name: SNAPSHOT_ALL_JOB, opts: { removeOnComplete: 10, removeOnFail: 10 } },
    );
    this.logger.log('Scheduled project health snapshots (daily 03:00)');
  }
}
