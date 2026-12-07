import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type CreateTaskCommentInput,
  type TaskComment,
  type TaskTimeline,
  type TaskTimelineQuery,
  type UpdateTaskCommentInput,
  zCreateTaskCommentInput,
  zId,
  zTaskComment,
  zTaskTimeline,
  zTaskTimelineQuery,
  zUpdateTaskCommentInput,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody, zodParam, zodQuery } from '../common/pipes/zod-validation.pipe';
import {
  ApiErrorResponses,
  ApiUuidParam,
  ApiZodBody,
  ApiZodQuery,
  ApiZodResponse,
} from '../common/swagger';
import { TaskCommentsService } from './task-comments.service';

/**
 * A task's timeline (comments + activity) and its comments. Every route is
 * a 404 when the task isn't yours, and editing or deleting a comment that
 * isn't yours is a 404 too.
 */
@ApiTags('task-comments')
@ApiErrorResponses(401)
@Controller('tasks/:id')
export class TaskCommentsController {
  constructor(private readonly comments: TaskCommentsService) {}

  @Get('timeline')
  @ApiOperation({
    operationId: 'getTaskTimeline',
    summary: 'A task’s comments and activity, newest first (cursor-paginated)',
  })
  @ApiUuidParam()
  @ApiZodQuery(zTaskTimelineQuery)
  @ApiZodResponse({ status: 200, description: 'One page of the timeline', schema: zTaskTimeline })
  @ApiErrorResponses(400, 404)
  timeline(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Query(zodQuery(zTaskTimelineQuery)) query: TaskTimelineQuery,
  ): Promise<TaskTimeline> {
    return this.comments.timeline(userId, id, query.before, query.limit);
  }

  @Post('comments')
  @HttpCode(201)
  @ApiOperation({ operationId: 'createTaskComment', summary: 'Comment on a task' })
  @ApiUuidParam()
  @ApiZodBody(zCreateTaskCommentInput)
  @ApiZodResponse({ status: 201, description: 'The comment', schema: zTaskComment })
  @ApiErrorResponses(400, 404)
  create(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zCreateTaskCommentInput)) input: CreateTaskCommentInput,
  ): Promise<TaskComment> {
    return this.comments.create(userId, id, input.body);
  }

  @Patch('comments/:commentId')
  @ApiOperation({ operationId: 'updateTaskComment', summary: 'Edit your comment' })
  @ApiUuidParam()
  @ApiUuidParam('commentId')
  @ApiZodBody(zUpdateTaskCommentInput)
  @ApiZodResponse({ status: 200, description: 'The edited comment', schema: zTaskComment })
  @ApiErrorResponses(400, 404)
  update(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Param('commentId', zodParam(zId)) commentId: string,
    @Body(zodBody(zUpdateTaskCommentInput)) input: UpdateTaskCommentInput,
  ): Promise<TaskComment> {
    return this.comments.update(userId, id, commentId, input.body);
  }

  @Delete('comments/:commentId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteTaskComment', summary: 'Delete your comment' })
  @ApiUuidParam()
  @ApiUuidParam('commentId')
  @ApiZodResponse({ status: 204, description: 'Deleted' })
  @ApiErrorResponses(400, 404)
  async delete(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Param('commentId', zodParam(zId)) commentId: string,
  ): Promise<void> {
    await this.comments.delete(userId, id, commentId);
  }
}
