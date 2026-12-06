import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type AiStatus,
  type ParsedTask,
  type ParseTaskInput,
  zAiStatus,
  zParsedTask,
  zParseTaskInput,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodBody, ApiZodResponse } from '../common/swagger';
import { AiProviderService } from './ai-provider.service';
import { NlTaskService } from './nl-task.service';

@ApiTags('ai')
@ApiErrorResponses(401)
@Controller('ai')
export class AiController {
  constructor(
    private readonly ai: AiProviderService,
    private readonly nlTask: NlTaskService,
  ) {}

  @Get('status')
  @ApiOperation({
    operationId: 'getAiStatus',
    summary: 'Whether the AI features are on, and the model',
  })
  @ApiZodResponse({ status: 200, description: 'AI status', schema: zAiStatus })
  status(): AiStatus {
    return this.ai.status();
  }

  /** A proposal only: nothing is saved. The client creates the task after review. */
  @Post('parse-task')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'parseTask',
    summary: 'Read a plain-English sentence as a task proposal (writes nothing)',
  })
  @ApiZodBody(zParseTaskInput)
  @ApiZodResponse({ status: 200, description: 'The proposed task', schema: zParsedTask })
  @ApiErrorResponses(400, 429, 502, 503)
  parseTask(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zParseTaskInput)) input: ParseTaskInput,
  ): Promise<ParsedTask> {
    return this.nlTask.parse(userId, input.text);
  }
}
