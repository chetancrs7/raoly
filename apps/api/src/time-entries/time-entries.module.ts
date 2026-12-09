import { Module } from '@nestjs/common';

import { ProjectsModule } from '../projects';
import { TasksModule } from '../tasks';
import { TimeEntriesController } from './time-entries.controller';
import { TimeEntriesRepository } from './time-entries.repository';
import { TimeEntriesService } from './time-entries.service';
import { TimerController } from './timer.controller';
import { TimerRepository } from './timer.repository';
import { TimerService } from './timer.service';

@Module({
  // Ownership checks go through the projects and tasks services.
  // AuditService comes from the global AuditModule.
  imports: [ProjectsModule, TasksModule],
  controllers: [TimeEntriesController, TimerController],
  providers: [TimeEntriesService, TimeEntriesRepository, TimerService, TimerRepository],
  exports: [TimeEntriesService],
})
export class TimeEntriesModule {}
