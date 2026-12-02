import { Module } from '@nestjs/common';

import { ProjectsModule } from '../projects';
import { TaskEvents } from './task-events';
import { TasksController } from './tasks.controller';
import { TasksRepository } from './tasks.repository';
import { TasksService } from './tasks.service';

@Module({
  imports: [ProjectsModule], // TasksService checks project ownership via ProjectsService
  controllers: [TasksController],
  providers: [TasksService, TasksRepository, TaskEvents],
  // Time entries check task ownership through the service; Google Tasks sync
  // listens to TaskEvents.
  exports: [TasksService, TaskEvents],
})
export class TasksModule {}
