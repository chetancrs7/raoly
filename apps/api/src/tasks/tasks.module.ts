import { Module } from '@nestjs/common';

import { ProjectsModule } from '../projects';
import { TaskActivityModule } from '../task-activity';
import { TaskDependenciesController } from './task-dependencies.controller';
import { TaskDependenciesRepository } from './task-dependencies.repository';
import { TaskDependenciesService } from './task-dependencies.service';
import { TaskEvents } from './task-events';
import { TasksController } from './tasks.controller';
import { TasksRepository } from './tasks.repository';
import { TasksService } from './tasks.service';

@Module({
  // TasksService checks project ownership via ProjectsService and records
  // what changed to the task's timeline.
  imports: [ProjectsModule, TaskActivityModule],
  controllers: [TasksController, TaskDependenciesController],
  providers: [
    TasksService,
    TasksRepository,
    TaskEvents,
    TaskDependenciesService,
    // TasksRepository reads blocker counts from here; it never needs TasksRepository back.
    TaskDependenciesRepository,
  ],
  // Time entries check task ownership through the service; Google Tasks sync
  // listens to TaskEvents.
  exports: [TasksService, TaskEvents],
})
export class TasksModule {}
