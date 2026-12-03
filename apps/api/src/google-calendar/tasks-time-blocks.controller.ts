import { Body, Controller, Delete, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type BlockTimeInput,
  type BlockTimeResult,
  type UpdateBlockTimeInput,
  zBlockTimeInput,
  zBlockTimeResult,
  zId,
  zUpdateBlockTimeInput,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody, zodParam } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiUuidParam, ApiZodBody, ApiZodResponse } from '../common/swagger';
import { TimeBlocksService } from './time-blocks.service';

/** A task's time block on the primary Google Calendar. */
@ApiTags('tasks')
@ApiErrorResponses(401)
@Controller('tasks')
export class TasksTimeBlocksController {
  constructor(private readonly blocks: TimeBlocksService) {}

  /**
   * 403 without Google (or without permission to create events), 404 for an
   * unknown task, 409 if it already has a block or the start is more than 7
   * days ago or a year ahead, 502 if Google fails.
   */
  @Post(':id/block-time')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'blockTaskTime',
    summary: 'Block time for a task: an event on your primary Google Calendar',
  })
  @ApiUuidParam()
  @ApiZodBody(zBlockTimeInput)
  @ApiZodResponse({ status: 200, description: 'The time block', schema: zBlockTimeResult })
  @ApiErrorResponses(400, 403, 404, 409)
  block(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zBlockTimeInput)) body: BlockTimeInput,
  ): Promise<BlockTimeResult> {
    return this.blocks.block(userId, id, body);
  }

  /**
   * Move and/or resize the block. 404 when the task has no block; a block
   * deleted in Google is created again at the new time (the result's
   * `googleCalendarEventId` is then new). 403, 409 and 502 as for blocking.
   */
  @Patch(':id/block-time')
  @ApiOperation({
    operationId: 'updateTaskBlockTime',
    summary: 'Move or resize a task’s time block',
  })
  @ApiUuidParam()
  @ApiZodBody(zUpdateBlockTimeInput)
  @ApiZodResponse({ status: 200, description: 'The moved block', schema: zBlockTimeResult })
  @ApiErrorResponses(400, 403, 404, 409)
  update(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zUpdateBlockTimeInput)) body: UpdateBlockTimeInput,
  ): Promise<BlockTimeResult> {
    return this.blocks.update(userId, id, body);
  }

  /** 204 whether or not there was a block. */
  @Delete(':id/block-time')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'unblockTaskTime',
    summary: 'Remove a task’s time block (deletes the Google Calendar event)',
  })
  @ApiUuidParam()
  @ApiZodResponse({ status: 204, description: 'Removed (or there was none)' })
  @ApiErrorResponses(400, 404)
  async unblock(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<void> {
    await this.blocks.unblock(userId, id);
  }
}
