import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type BulkTaskInput,
  type BulkTaskResult,
  type CreateTaskInput,
  type ReorderTasksInput,
  type ReorderTasksResult,
  type Task,
  type TaskList,
  type TaskTree,
  type UpdateTaskInput,
  zBulkTaskInput,
  zBulkTaskResult,
  zCreateTaskInput,
  zId,
  zPaginationQuery,
  zReorderTasksInput,
  zReorderTasksResult,
  zTask,
  zTaskFilter,
  zTaskList,
  zTaskTree,
  zUpdateTaskInput,
} from '@pm/shared';
import { z } from 'zod';

import { CurrentUser } from '../auth';
import { zodBody, zodParam, zodQuery } from '../common/pipes/zod-validation.pipe';
import {
  ApiErrorResponses,
  ApiUuidParam,
  ApiZodBody,
  ApiZodQuery,
  ApiZodResponse,
} from '../common/swagger';
import { TasksService } from './tasks.service';

// Flat query string, e.g. ?projectId=…&status=todo&overdueOnly=true&tags=a&tags=b
// A single ?tags=a arrives as a string, so wrap it in an array first.
const zListTasksQuery = zPaginationQuery.extend(zTaskFilter.shape).extend({
  tags: z.preprocess((v) => (typeof v === 'string' ? [v] : v), zTaskFilter.shape.tags),
});
type ListTasksQuery = z.infer<typeof zListTasksQuery>;

// The same query as the client sees it: flags are booleans (serialized as
// "true"/"false", which z.stringbool accepts) and tags a plain string array.
const zListTasksQueryDoc = zPaginationQuery.extend(zTaskFilter.shape).extend({
  overdueOnly: z.boolean().optional(),
  noDueDate: z.boolean().optional(),
  rootOnly: z.boolean().optional(),
});

const zTaskTreeQuery = z.object({ projectId: zId });
type TaskTreeQuery = z.infer<typeof zTaskTreeQuery>;

@ApiTags('tasks')
@ApiErrorResponses(401)
@Controller('tasks')
export class TasksController {
  constructor(private readonly service: TasksService) {}

  @Get()
  @ApiOperation({ operationId: 'listTasks', summary: 'List tasks (paginated, filtered)' })
  @ApiZodQuery(zListTasksQueryDoc)
  @ApiZodResponse({ status: 200, description: 'Paginated task list', schema: zTaskList })
  @ApiErrorResponses(400)
  list(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zListTasksQuery)) query: ListTasksQuery,
  ): Promise<TaskList> {
    const { page, pageSize, ...filter } = query;
    return this.service.list(userId, filter, page, pageSize);
  }

  // Declared before ':id' so /tasks/tree is not read as a task id.
  @Get('tree')
  @ApiOperation({
    operationId: 'getTasksTree',
    summary: 'Get all tasks for a project with subtasks nested',
  })
  @ApiZodQuery(zTaskTreeQuery)
  @ApiZodResponse({
    status: 200,
    description: 'Array of root tasks, each with subtasks[]',
    schema: zTaskTree,
  })
  @ApiErrorResponses(400, 404)
  tree(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zTaskTreeQuery)) query: TaskTreeQuery,
  ): Promise<TaskTree> {
    return this.service.tree(userId, query.projectId);
  }

  @Get(':id')
  @ApiOperation({ operationId: 'getTask', summary: 'Get a single task by ID' })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'The task', schema: zTask })
  @ApiErrorResponses(400, 404)
  get(@CurrentUser('id') userId: string, @Param('id', zodParam(zId)) id: string): Promise<Task> {
    return this.service.get(userId, id);
  }

  /** 201 Created. */
  @Post()
  @ApiOperation({ operationId: 'createTask', summary: 'Create a task or subtask' })
  @ApiZodBody(zCreateTaskInput)
  @ApiZodResponse({ status: 201, description: 'Created task', schema: zTask })
  @ApiErrorResponses(400, 404, 409)
  create(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zCreateTaskInput)) input: CreateTaskInput,
  ): Promise<Task> {
    return this.service.create(userId, input);
  }

  /**
   * A board column of one project after a drag: its tasks top to bottom.
   * Tasks from other columns take this status. 404 if the project isn't
   * yours; tasks that aren't yours or in this project are skipped. Declared
   * before the `:id` routes.
   */
  @Post('reorder')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'reorderTasks',
    summary: 'Set the order of a project’s status column (moving tasks into it)',
  })
  @ApiZodBody(zReorderTasksInput)
  @ApiZodResponse({ status: 200, description: 'How many moved', schema: zReorderTasksResult })
  @ApiErrorResponses(400, 404)
  reorder(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zReorderTasksInput)) input: ReorderTasksInput,
  ): Promise<ReorderTasksResult> {
    return this.service.reorder(userId, input);
  }

  /**
   * One operation on up to 100 tasks, with a result per task. Declared
   * before the `:id` routes so /tasks/bulk is not read as a task id.
   */
  @Post('bulk')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'bulkUpdateTasks',
    summary: 'Bulk task operation (complete/reopen/delete/move/set-priority/add-tags)',
  })
  @ApiZodBody(zBulkTaskInput)
  @ApiZodResponse({ status: 200, description: 'Per-task result', schema: zBulkTaskResult })
  @ApiErrorResponses(400, 404)
  bulk(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zBulkTaskInput)) input: BulkTaskInput,
  ): Promise<BulkTaskResult> {
    return this.service.bulk(userId, input);
  }

  @Patch(':id')
  @ApiOperation({ operationId: 'updateTask', summary: 'Update a task (partial)' })
  @ApiUuidParam()
  @ApiZodBody(zUpdateTaskInput)
  @ApiZodResponse({ status: 200, description: 'Updated task', schema: zTask })
  @ApiErrorResponses(400, 404, 409)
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
  @ApiOperation({ operationId: 'completeTask', summary: 'Mark a task done (idempotent)' })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'The done task', schema: zTask })
  @ApiErrorResponses(400, 404)
  complete(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<Task> {
    return this.service.complete(userId, id);
  }

  /** done/cancelled → todo, completedAt → null. Idempotent. */
  @Post(':id/reopen')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'reopenTask',
    summary: 'Reopen a done or cancelled task (idempotent)',
  })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'The reopened task', schema: zTask })
  @ApiErrorResponses(400, 404)
  reopen(@CurrentUser('id') userId: string, @Param('id', zodParam(zId)) id: string): Promise<Task> {
    return this.service.reopen(userId, id);
  }

  /** Hard delete; subtasks cascade, time entries are unlinked. 204 No Content. */
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'deleteTask',
    summary: 'Delete a task; subtasks cascade, time entries are unlinked',
  })
  @ApiUuidParam()
  @ApiZodResponse({ status: 204, description: 'Deleted' })
  @ApiErrorResponses(400, 404)
  async delete(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<void> {
    await this.service.delete(userId, id);
  }
}
