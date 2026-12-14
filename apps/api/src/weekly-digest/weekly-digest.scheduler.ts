import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  SEND_DUE_DIGESTS_JOB,
  WEEKLY_DIGEST_PATTERN,
  WEEKLY_DIGEST_QUEUE,
  WEEKLY_DIGEST_SCHEDULER_ID,
} from './weekly-digest.queue';

/**
 * Schedules the hourly digest check. Hourly rather than one fixed cron, so
 * each user gets theirs at their own day and hour (preferences) in their zone. `upsertJobScheduler`
 * with a fixed id is idempotent: restarts never add a second schedule.
 */
@Injectable()
export class WeeklyDigestScheduler implements OnModuleInit {
  private readonly logger = new Logger(WeeklyDigestScheduler.name);

  constructor(@InjectQueue(WEEKLY_DIGEST_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      WEEKLY_DIGEST_SCHEDULER_ID,
      { pattern: WEEKLY_DIGEST_PATTERN },
      { name: SEND_DUE_DIGESTS_JOB, opts: { removeOnComplete: 50, removeOnFail: 50 } },
    );
    this.logger.log(
      'Scheduled weekly digest check (hourly; each user’s day and hour, default Sunday 18:00)',
    );
  }
}
