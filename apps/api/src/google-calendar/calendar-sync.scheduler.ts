import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  CALENDAR_SYNC_QUEUE,
  SYNC_ALL_CALENDARS_JOB,
  SYNC_CALENDARS_PATTERN,
  SYNC_CALENDARS_SCHEDULER_ID,
} from './calendar-sync.queue';

/**
 * Schedules the calendar sync every 15 minutes (fresher than Google Tasks'
 * 30: today's meetings matter more). `upsertJobScheduler` with a fixed id
 * is idempotent, so API restarts never add a second schedule.
 */
@Injectable()
export class CalendarSyncScheduler implements OnModuleInit {
  private readonly logger = new Logger(CalendarSyncScheduler.name);

  constructor(@InjectQueue(CALENDAR_SYNC_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      SYNC_CALENDARS_SCHEDULER_ID,
      { pattern: SYNC_CALENDARS_PATTERN },
      { name: SYNC_ALL_CALENDARS_JOB, opts: { removeOnComplete: 100, removeOnFail: 50 } },
    );
    this.logger.log('Scheduled Google Calendar sync (every 15 minutes)');
  }
}
