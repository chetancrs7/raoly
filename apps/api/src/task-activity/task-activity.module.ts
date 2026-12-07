import { Module } from '@nestjs/common';

import { TaskActivityRepository } from './task-activity.repository';
import { TaskActivityService } from './task-activity.service';

/** The task timeline's activity log: written by tasks, dependencies and time blocks. */
@Module({
  providers: [TaskActivityRepository, TaskActivityService],
  exports: [TaskActivityService],
})
export class TaskActivityModule {}
