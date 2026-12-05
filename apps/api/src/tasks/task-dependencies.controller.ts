import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type AddDependencyInput,
  type TaskDependenciesResponse,
  zAddDependencyInput,
  zId,
  zTaskDependenciesResponse,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody, zodParam } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiUuidParam, ApiZodBody, ApiZodResponse } from '../common/swagger';
import { TaskDependenciesService } from './task-dependencies.service';

/** "Blocked by" links: `:id` is the blocked task, `dependsOnTaskId` its blocker. */
@ApiTags('tasks')
@ApiErrorResponses(401)
@Controller('tasks/:id/dependencies')
export class TaskDependenciesController {
  constructor(private readonly service: TaskDependenciesService) {}

  @Get()
  @ApiOperation({
    operationId: 'listTaskDependencies',
    summary: 'A task’s blockers and the tasks it blocks',
  })
  @ApiUuidParam()
  @ApiZodResponse({
    status: 200,
    description: 'Both directions',
    schema: zTaskDependenciesResponse,
  })
  @ApiErrorResponses(400, 404)
  list(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<TaskDependenciesResponse> {
    return this.service.listForTask(userId, id);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({
    operationId: 'addTaskDependency',
    summary: 'Mark a task as blocked by another task in the same project',
  })
  @ApiUuidParam()
  @ApiZodBody(zAddDependencyInput)
  @ApiZodResponse({ status: 201, description: 'Added' })
  @ApiErrorResponses(400, 404, 409)
  async add(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zAddDependencyInput)) input: AddDependencyInput,
  ): Promise<void> {
    await this.service.addDependency(userId, id, input.dependsOnTaskId);
  }

  @Delete(':dependsOnTaskId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'removeTaskDependency', summary: 'Remove a blocker' })
  @ApiUuidParam()
  @ApiUuidParam('dependsOnTaskId')
  @ApiZodResponse({ status: 204, description: 'Removed' })
  @ApiErrorResponses(400, 404)
  async remove(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Param('dependsOnTaskId', zodParam(zId)) dependsOnTaskId: string,
  ): Promise<void> {
    await this.service.removeDependency(userId, id, dependsOnTaskId);
  }
}
