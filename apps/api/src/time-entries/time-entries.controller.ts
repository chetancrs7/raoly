import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type CreateTimeEntryInput,
  type TimeEntry,
  type TimeEntryList,
  type TimeEntrySummary,
  type TimeEntrySummaryQuery,
  type UpdateTimeEntryInput,
  zCreateTimeEntryInput,
  zId,
  zPaginationQuery,
  zTimeEntry,
  zTimeEntryFilter,
  zTimeEntryList,
  zTimeEntrySummary,
  zTimeEntrySummaryQuery,
  zUpdateTimeEntryInput,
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
import { TimeEntriesService } from './time-entries.service';

// Flat query string: ?page=1&projectId=…&from=…&to=…&source=timer&billableOnly=true
const zListTimeEntriesQuery = zPaginationQuery.extend(zTimeEntryFilter.shape);
type ListTimeEntriesQuery = z.infer<typeof zListTimeEntriesQuery>;

// As the client sees it: billableOnly is a boolean (sent as "true"/"false").
const zListTimeEntriesQueryDoc = zListTimeEntriesQuery.extend({
  billableOnly: z.boolean().optional(),
});

@ApiTags('time-entries')
@ApiErrorResponses(401)
@Controller('time-entries')
export class TimeEntriesController {
  constructor(private readonly service: TimeEntriesService) {}

  @Get()
  @ApiOperation({
    operationId: 'listTimeEntries',
    summary: 'List time entries, newest first (paginated, filtered)',
  })
  @ApiZodQuery(zListTimeEntriesQueryDoc)
  @ApiZodResponse({ status: 200, description: 'Paginated time entries', schema: zTimeEntryList })
  @ApiErrorResponses(400)
  list(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zListTimeEntriesQuery)) query: ListTimeEntriesQuery,
  ): Promise<TimeEntryList> {
    const { page, pageSize, ...filter } = query;
    return this.service.list(userId, filter, page, pageSize);
  }

  // Before ':id', so "summary" isn't parsed as an id.
  @Get('summary')
  @ApiOperation({
    operationId: 'getTimeEntrySummary',
    summary: 'Total minutes per project, UTC day or source in a time range',
  })
  @ApiZodQuery(zTimeEntrySummaryQuery)
  @ApiZodResponse({ status: 200, description: 'Totals and buckets', schema: zTimeEntrySummary })
  @ApiErrorResponses(400)
  summary(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zTimeEntrySummaryQuery)) query: TimeEntrySummaryQuery,
  ): Promise<TimeEntrySummary> {
    return this.service.summary(userId, query);
  }

  @Get(':id')
  @ApiOperation({ operationId: 'getTimeEntry', summary: 'Get a time entry by ID' })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'The time entry', schema: zTimeEntry })
  @ApiErrorResponses(400, 404)
  get(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<TimeEntry> {
    return this.service.get(userId, id);
  }

  /** 201 Created. `mode` picks manual (durationMinutes) or timer/pomodoro (endedAt). */
  @Post()
  @ApiOperation({
    operationId: 'createTimeEntry',
    summary: 'Log time: manual (duration) or timer/pomodoro (end time)',
  })
  @ApiZodBody(zCreateTimeEntryInput)
  @ApiZodResponse({ status: 201, description: 'Created time entry', schema: zTimeEntry })
  @ApiErrorResponses(400, 404, 409)
  create(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zCreateTimeEntryInput)) input: CreateTimeEntryInput,
  ): Promise<TimeEntry> {
    return this.service.create(userId, input);
  }

  @Patch(':id')
  @ApiOperation({
    operationId: 'updateTimeEntry',
    summary: 'Update a time entry (partial; start, end and duration stay consistent)',
  })
  @ApiUuidParam()
  @ApiZodBody(zUpdateTimeEntryInput)
  @ApiZodResponse({ status: 200, description: 'Updated time entry', schema: zTimeEntry })
  @ApiErrorResponses(400, 404, 409)
  update(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zUpdateTimeEntryInput)) input: UpdateTimeEntryInput,
  ): Promise<TimeEntry> {
    return this.service.update(userId, id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteTimeEntry', summary: 'Delete a time entry' })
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
