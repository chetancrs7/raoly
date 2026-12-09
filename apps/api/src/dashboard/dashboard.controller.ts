import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type DashboardLayout,
  type PutDashboardLayoutInput,
  zDashboardLayout,
  zPutDashboardLayoutInput,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodBody, ApiZodResponse } from '../common/swagger';
import { DashboardLayoutService } from './dashboard-layout.service';

@ApiTags('dashboard')
@ApiErrorResponses(401)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly service: DashboardLayoutService) {}

  @Get('layout')
  @ApiOperation({
    operationId: 'getDashboardLayout',
    summary: 'Your dashboard layout (the default if you never saved one)',
  })
  @ApiZodResponse({ status: 200, description: 'Dashboard layout', schema: zDashboardLayout })
  get(@CurrentUser('id') userId: string): Promise<DashboardLayout> {
    return this.service.get(userId);
  }

  @Put('layout')
  @ApiOperation({
    operationId: 'putDashboardLayout',
    summary: 'Save the dashboard layout: every widget once, in order (replaces it)',
  })
  @ApiZodBody(zPutDashboardLayoutInput)
  @ApiZodResponse({ status: 200, description: 'Saved layout', schema: zDashboardLayout })
  @ApiErrorResponses(400)
  set(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zPutDashboardLayoutInput)) input: PutDashboardLayoutInput,
  ): Promise<DashboardLayout> {
    return this.service.set(userId, input);
  }

  @Post('layout/reset')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'postDashboardLayoutReset',
    summary: 'Back to the default layout (deletes the saved one)',
  })
  @ApiZodResponse({ status: 200, description: 'Default layout', schema: zDashboardLayout })
  reset(@CurrentUser('id') userId: string): Promise<DashboardLayout> {
    return this.service.reset(userId);
  }
}
