import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { GoogleModule } from '../google';
import { OPENAPI_ONLY } from '../openapi/mode';
import { ProjectsModule } from '../projects';
import { TaskActivityModule } from '../task-activity';
import { TasksModule } from '../tasks';
import { CalendarCleanup } from './calendar-cleanup';
import { CalendarSyncProcessor } from './calendar-sync.processor';
import { CALENDAR_SYNC_QUEUE } from './calendar-sync.queue';
import { CalendarSyncScheduler } from './calendar-sync.scheduler';
import { CalendarSyncService } from './calendar-sync.service';
import { GoogleCalendarClient } from './google-calendar.client';
import { GoogleCalendarController } from './google-calendar.controller';
import { GoogleCalendarRepository } from './google-calendar.repository';
import { TasksTimeBlocksController } from './tasks-time-blocks.controller';
import { TimeBlocksService } from './time-blocks.service';

/**
 * The Google Calendar mirror, and time blocks (the one thing Raoly writes). The queue, its worker and the scheduler
 * are left out while the OpenAPI spec is generated (no Redis there).
 */
@Module({
  imports: [
    GoogleModule,
    TasksModule,
    ProjectsModule,
    TaskActivityModule,
    ...(OPENAPI_ONLY ? [] : [BullModule.registerQueue({ name: CALENDAR_SYNC_QUEUE })]),
  ],
  controllers: [GoogleCalendarController, TasksTimeBlocksController],
  providers: [
    GoogleCalendarClient,
    CalendarSyncService,
    GoogleCalendarRepository,
    CalendarCleanup,
    TimeBlocksService,
    ...(OPENAPI_ONLY ? [] : [CalendarSyncProcessor, CalendarSyncScheduler]),
  ],
  exports: [CalendarSyncService, GoogleCalendarRepository],
})
export class GoogleCalendarModule {}
