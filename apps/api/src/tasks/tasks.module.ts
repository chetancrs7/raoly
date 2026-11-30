import { Module } from '@nestjs/common';

import { ProjectsModule } from '../projects';
import { TasksController } from './tasks.controller';
import { TasksRepository } from './tasks.repository';
import { TasksService } from './tasks.service';

@Module({
  imports: [ProjectsModule], // TasksService checks project ownership via ProjectsService
  controllers: [TasksController],
  providers: [TasksService, TasksRepository],
  // The time entries module checks task ownership through the service.
  exports: [TasksService],
})
export class TasksModule {}
