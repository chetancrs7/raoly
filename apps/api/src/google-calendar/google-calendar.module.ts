import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { GoogleModule } from '../google';
import { OPENAPI_ONLY } from '../openapi/mode';
import { CalendarCleanup } from './calendar-cleanup';
import { CalendarSyncProcessor } from './calendar-sync.processor';
import { CALENDAR_SYNC_QUEUE } from './calendar-sync.queue';
import { CalendarSyncScheduler } from './calendar-sync.scheduler';
import { CalendarSyncService } from './calendar-sync.service';
import { GoogleCalendarClient } from './google-calendar.client';
import { GoogleCalendarController } from './google-calendar.controller';
import { GoogleCalendarRepository } from './google-calendar.repository';

/**
 * Read-only Google Calendar mirror. The queue, its worker and the scheduler
 * are left out while the OpenAPI spec is generated (no Redis there).
 */
@Module({
  imports: [
    GoogleModule,
    ...(OPENAPI_ONLY ? [] : [BullModule.registerQueue({ name: CALENDAR_SYNC_QUEUE })]),
  ],
  controllers: [GoogleCalendarController],
  providers: [
    GoogleCalendarClient,
    CalendarSyncService,
    GoogleCalendarRepository,
    CalendarCleanup,
    ...(OPENAPI_ONLY ? [] : [CalendarSyncProcessor, CalendarSyncScheduler]),
  ],
  exports: [CalendarSyncService, GoogleCalendarRepository],
})
export class GoogleCalendarModule {}
