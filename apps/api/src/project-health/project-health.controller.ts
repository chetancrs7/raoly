import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type ProjectHealth,
  type ProjectHealthQuery,
  type ProjectHealthSummary,
  type ProjectHealthWithHistory,
  zId,
  zProjectHealth,
  zProjectHealthQuery,
  zProjectHealthSummary,
  zProjectHealthWithHistory,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodParam, zodQuery } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiUuidParam, ApiZodQuery, ApiZodResponse } from '../common/swagger';
import { ProjectHealthService } from './project-health.service';

/** Project health scores. 404 for a project that isn't yours. */
@ApiTags('project-health')
@ApiErrorResponses(401)
@Controller()
export class ProjectHealthController {
  constructor(private readonly health: ProjectHealthService) {}

  @Get('projects/:id/health')
  @ApiOperation({
    operationId: 'getProjectHealth',
    summary: 'A project’s health: score, breakdown and 90 days of daily history',
  })
  @ApiUuidParam()
  @ApiZodQuery(zProjectHealthQuery)
  @ApiZodResponse({ status: 200, description: 'Health', schema: zProjectHealthWithHistory })
  @ApiErrorResponses(400, 404)
  get(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Query(zodQuery(zProjectHealthQuery)) q: ProjectHealthQuery,
  ): Promise<ProjectHealthWithHistory> {
    return this.health.get(userId, id, { recompute: q.recompute });
  }

  /** 409 for an archived or completed project (its last score is kept). */
  @Post('projects/:id/health/recompute')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'recomputeProjectHealth',
    summary: 'Compute a project’s health now and save it as a snapshot',
  })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'Fresh health', schema: zProjectHealth })
  @ApiErrorResponses(400, 404, 409)
  recompute(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<ProjectHealth> {
    return this.health.recompute(userId, id);
  }

  @Get('projects-health/summary')
  @ApiOperation({
    operationId: 'getProjectsHealthSummary',
    summary: 'Every active project’s score, lowest first, with its 7-day change',
  })
  @ApiZodResponse({ status: 200, description: 'Summary', schema: zProjectHealthSummary })
  summary(@CurrentUser('id') userId: string): Promise<ProjectHealthSummary> {
    return this.health.summary(userId);
  }
}
