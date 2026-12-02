import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { googleErrorMessage } from '../google/google-errors';
import { CALENDAR_SYNC_QUEUE, SYNC_ALL_CALENDARS_JOB } from './calendar-sync.queue';
import { CalendarSyncService, usersWithCalendarAccess } from './calendar-sync.service';

/**
 * Runs the 15-minute calendar sync: every user whose Google connection
 * includes Calendar, one after another. One user failing doesn't stop the
 * others; users without Calendar access are never visited.
 */
@Processor(CALENDAR_SYNC_QUEUE, { concurrency: 1 })
export class CalendarSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(CalendarSyncProcessor.name);

  constructor(private readonly sync: CalendarSyncService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== SYNC_ALL_CALENDARS_JOB) {
      this.logger.warn(`Unknown job "${job.name}" ignored`);
      return;
    }
    for (const userId of await usersWithCalendarAccess()) {
      try {
        await this.sync.sync(userId);
      } catch (err) {
        this.logger.warn(`Calendar sync for ${userId} failed: ${googleErrorMessage(err)}`);
      }
    }
  }
}
