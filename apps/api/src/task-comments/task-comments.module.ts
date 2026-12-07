import { Module } from '@nestjs/common';

import { TaskActivityModule } from '../task-activity';
import { TasksModule } from '../tasks';
import { TaskCommentsController } from './task-comments.controller';
import { TaskCommentsRepository } from './task-comments.repository';
import { TaskCommentsService } from './task-comments.service';

/** Comments on tasks, and the timeline that merges them with the activity. */
@Module({
  imports: [TasksModule, TaskActivityModule],
  controllers: [TaskCommentsController],
  providers: [TaskCommentsRepository, TaskCommentsService],
})
export class TaskCommentsModule {}
