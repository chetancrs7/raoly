import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type StartTimerInput,
  type StopTimerInput,
  type TimeEntry,
  type TimerStartResult,
  type TimerStatus,
  zStartTimerInput,
  zStopTimerInput,
  zTimeEntry,
  zTimerStartResult,
  zTimerStatus,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodBody, ApiZodResponse } from '../common/swagger';
import { TimerService } from './timer.service';

/** An empty request body arrives as undefined: treat it as `{}`. */
const zStopBody = zStopTimerInput.optional().transform((v) => v ?? {});

@ApiTags('timers')
@ApiErrorResponses(401)
@Controller('timers')
export class TimerController {
  constructor(private readonly service: TimerService) {}

  @Get('current')
  @ApiOperation({
    operationId: 'getCurrentTimer',
    summary: 'The running timer, if any (elapsedSeconds computed by the server)',
  })
  @ApiZodResponse({ status: 200, description: 'Timer status', schema: zTimerStatus })
  current(@CurrentUser('id') userId: string): Promise<TimerStatus> {
    return this.service.current(userId);
  }

  /**
   * 200, not 201: nothing is created yet, and starting while a timer runs
   * returns that timer unchanged (`alreadyRunning: true`).
   */
  @Post('start')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'startTimer',
    summary: 'Start a timer; returns the running one if a timer is already going',
  })
  @ApiZodBody(zStartTimerInput)
  @ApiZodResponse({ status: 200, description: 'The running timer', schema: zTimerStartResult })
  @ApiErrorResponses(400, 404, 409)
  start(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zStartTimerInput)) input: StartTimerInput,
  ): Promise<TimerStartResult> {
    return this.service.start(userId, input);
  }

  /**
   * 201: stopping creates the time entry. 404 if no timer is running, 409 if
   * `endedAt` doesn't fit the timer (the timer then keeps running). The body
   * is optional: no body means "now", exactly as before it existed.
   */
  @Post('stop')
  @HttpCode(201)
  @ApiOperation({
    operationId: 'stopTimer',
    summary: 'Stop the running timer (now, or at endedAt) and save it as a time entry',
  })
  @ApiZodBody(zStopTimerInput, { required: false })
  @ApiZodResponse({ status: 201, description: 'Created time entry', schema: zTimeEntry })
  @ApiErrorResponses(400, 404, 409)
  stop(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zStopBody)) input: StopTimerInput,
  ): Promise<TimeEntry> {
    return this.service.stop(userId, input);
  }
}
