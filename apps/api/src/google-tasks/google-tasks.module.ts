import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { GoogleModule } from '../google';
import { OPENAPI_ONLY } from '../openapi/mode';
import { TasksModule } from '../tasks';
import { GoogleTasksClient } from './google-tasks.client';
import { TaskSyncProcessor } from './task-sync.processor';
import { TASK_SYNC_QUEUE } from './task-sync.queue';
import { TaskSyncScheduler } from './task-sync.scheduler';
import { TaskSyncService } from './task-sync.service';
import { TasksSyncController } from './tasks-sync.controller';

/**
 * One-way Google Tasks mirror. The queue, its worker and the scheduler are
 * left out while the OpenAPI spec is generated (no Redis there); the
 * controller and the sync service are all the spec needs.
 */
@Module({
  imports: [
    GoogleModule,
    TasksModule,
    ...(OPENAPI_ONLY ? [] : [BullModule.registerQueue({ name: TASK_SYNC_QUEUE })]),
  ],
  controllers: [TasksSyncController],
  providers: [
    GoogleTasksClient,
    TaskSyncService,
    ...(OPENAPI_ONLY ? [] : [TaskSyncProcessor, TaskSyncScheduler]),
  ],
  exports: [TaskSyncService],
})
export class GoogleTasksModule {}
