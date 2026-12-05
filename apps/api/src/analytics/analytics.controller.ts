import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type CommitActivityQuery,
  type CommitActivityResponse,
  type TimeHeatmapQuery,
  type TimeHeatmapResponse,
  zCommitActivityQuery,
  zCommitActivityResponse,
  zTimeHeatmapQuery,
  zTimeHeatmapResponse,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodQuery } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodQuery, ApiZodResponse } from '../common/swagger';
import { AnalyticsService } from './analytics.service';

/** Read-only aggregates for the dashboard's bottom band. */
@ApiTags('analytics')
@ApiErrorResponses(401)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly service: AnalyticsService) {}

  @Get('commits')
  @ApiOperation({
    operationId: 'getAnalyticsCommits',
    summary: 'Commits per project per day over the last N days (dense grid)',
  })
  @ApiZodQuery(zCommitActivityQuery)
  @ApiZodResponse({
    status: 200,
    description: 'Project × day grid',
    schema: zCommitActivityResponse,
  })
  @ApiErrorResponses(400)
  commits(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zCommitActivityQuery)) query: CommitActivityQuery,
  ): Promise<CommitActivityResponse> {
    return this.service.commits(userId, query);
  }

  @Get('time-heatmap')
  @ApiOperation({
    operationId: 'getAnalyticsTimeHeatmap',
    summary: 'Minutes tracked per weekday and hour over the last N weeks (7 × 24)',
  })
  @ApiZodQuery(zTimeHeatmapQuery)
  @ApiZodResponse({ status: 200, description: 'Weekday × hour grid', schema: zTimeHeatmapResponse })
  @ApiErrorResponses(400)
  timeHeatmap(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zTimeHeatmapQuery)) query: TimeHeatmapQuery,
  ): Promise<TimeHeatmapResponse> {
    return this.service.timeHeatmap(userId, query);
  }
}
