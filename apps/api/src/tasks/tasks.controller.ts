import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  type CreateTaskInput,
  type Task,
  type TaskList,
  type TaskTree,
  type UpdateTaskInput,
  zCreateTaskInput,
  zId,
  zPaginationQuery,
  zTaskFilter,
  zUpdateTaskInput,
} from '@pm/shared';
import { z } from 'zod';

import { CurrentUser } from '../auth';
import { zodBody, zodParam, zodQuery } from '../common/pipes/zod-validation.pipe';
import { TasksService } from './tasks.service';

// Flat query string, e.g. ?projectId=…&status=todo&overdueOnly=true&tags=a&tags=b
// A single ?tags=a arrives as a string, so wrap it in an array first.
const zListTasksQuery = zPaginationQuery.extend(zTaskFilter.shape).extend({
  tags: z.preprocess((v) => (typeof v === 'string' ? [v] : v), zTaskFilter.shape.tags),
});
type ListTasksQuery = z.infer<typeof zListTasksQuery>;

const zTaskTreeQuery = z.object({ projectId: zId });
type TaskTreeQuery = z.infer<typeof zTaskTreeQuery>;

@Controller('tasks')
export class TasksController {
  constructor(private readonly service: TasksService) {}

  @Get()
  list(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zListTasksQuery)) query: ListTasksQuery,
  ): Promise<TaskList> {
    const { page, pageSize, ...filter } = query;
    return this.service.list(userId, filter, page, pageSize);
  }

  // Declared before ':id' so /tasks/tree is not read as a task id.
  @Get('tree')
  tree(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zTaskTreeQuery)) query: TaskTreeQuery,
  ): Promise<TaskTree> {
    return this.service.tree(userId, query.projectId);
  }

  @Get(':id')
  get(@CurrentUser('id') userId: string, @Param('id', zodParam(zId)) id: string): Promise<Task> {
    return this.service.get(userId, id);
  }

  /** 201 Created. */
  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zCreateTaskInput)) input: CreateTaskInput,
  ): Promise<Task> {
    return this.service.create(userId, input);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zUpdateTaskInput)) input: UpdateTaskInput,
  ): Promise<Task> {
    return this.service.update(userId, id, input);
  }

  /** status → done, completedAt → now. Idempotent. */
  @Post(':id/complete')
  @HttpCode(200)
  complete(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<Task> {
    return this.service.complete(userId, id);
  }

  /** done/cancelled → todo, completedAt → null. Idempotent. */
  @Post(':id/reopen')
  @HttpCode(200)
  reopen(@CurrentUser('id') userId: string, @Param('id', zodParam(zId)) id: string): Promise<Task> {
    return this.service.reopen(userId, id);
  }

  /** Hard delete; subtasks cascade, time entries are unlinked. 204 No Content. */
  @Delete(':id')
  @HttpCode(204)
  async delete(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<void> {
    await this.service.delete(userId, id);
  }
}
