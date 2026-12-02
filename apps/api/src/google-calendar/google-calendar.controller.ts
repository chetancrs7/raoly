import { Body, Controller, Get, HttpCode, HttpException, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type ApiError,
  type CalendarEventList,
  type CalendarRange,
  type CalendarSyncResult,
  type CalendarSyncStatus,
  type SyncCalendarInput,
  type UserCalendarList,
  zCalendarEventList,
  zCalendarRange,
  zCalendarSyncResult,
  zCalendarSyncStatus,
  zSyncCalendarInput,
  zUserCalendarList,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody, zodQuery } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodBody, ApiZodQuery, ApiZodResponse } from '../common/swagger';
import { googleErrorMessage } from '../google/google-errors';
import { CalendarSyncService } from './calendar-sync.service';
import { GoogleCalendarRepository } from './google-calendar.repository';

/** An empty request body arrives as undefined: treat it as `{}`. */
const zSyncBody = zSyncCalendarInput.optional().transform((v) => v ?? {});

/**
 * The Google Calendar mirror: reads come from the local copy (fast, works
 * while Google is down); POST /calendar/sync refreshes it from Google.
 */
@ApiTags('calendar')
@ApiErrorResponses(401)
@Controller('calendar')
export class GoogleCalendarController {
  constructor(
    private readonly repo: GoogleCalendarRepository,
    private readonly sync: CalendarSyncService,
  ) {}

  @Get('events')
  @ApiOperation({
    operationId: 'listCalendarEvents',
    summary:
      'Synced events overlapping [from, to) (at most 100 days), by start; all calendars or one',
  })
  @ApiZodQuery(zCalendarRange)
  @ApiZodResponse({ status: 200, description: 'Events', schema: zCalendarEventList })
  @ApiErrorResponses(400)
  events(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zCalendarRange)) q: CalendarRange,
  ): Promise<CalendarEventList> {
    return this.repo.listRange(userId, new Date(q.from), new Date(q.to), q.calendarId);
  }

  @Get('calendars')
  @ApiOperation({
    operationId: 'listCalendars',
    summary: 'Your Google calendars with their colours (primary first); shown ones are synced',
  })
  @ApiZodResponse({ status: 200, description: 'Calendars', schema: zUserCalendarList })
  calendars(@CurrentUser('id') userId: string): Promise<UserCalendarList> {
    return this.repo.listCalendars(userId);
  }

  @Get('upcoming')
  @ApiOperation({
    operationId: 'listUpcomingCalendarEvents',
    summary: 'The next 5 events within 14 days, including one happening now',
  })
  @ApiZodResponse({ status: 200, description: 'Events', schema: zCalendarEventList })
  upcoming(@CurrentUser('id') userId: string): Promise<CalendarEventList> {
    return this.repo.listUpcoming(userId);
  }

  @Get('status')
  @ApiOperation({
    operationId: 'getCalendarSyncStatus',
    summary: 'When the calendar was last synced, and which window is mirrored',
  })
  @ApiZodResponse({ status: 200, description: 'Sync status', schema: zCalendarSyncStatus })
  status(@CurrentUser('id') userId: string): Promise<CalendarSyncStatus> {
    return this.sync.status(userId);
  }

  /** 403 unless Google is connected with Calendar access; 502 if Google fails. */
  @Post('sync')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'syncCalendar',
    summary:
      'Refresh the mirror from Google now: every shown calendar (default window: 30 days back, 90 ahead)',
  })
  @ApiZodBody(zSyncCalendarInput, { required: false })
  @ApiZodResponse({ status: 200, description: 'Sync result', schema: zCalendarSyncResult })
  @ApiErrorResponses(400, 403)
  async triggerSync(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zSyncBody)) body: SyncCalendarInput,
  ): Promise<CalendarSyncResult> {
    try {
      return await this.sync.sync(
        userId,
        body.from && body.to ? { from: body.from, to: body.to } : undefined,
      );
    } catch (err) {
      if (err instanceof HttpException) throw err;
      throw new HttpException(
        { error: { code: 'INTERNAL', message: googleErrorMessage(err) } } satisfies ApiError,
        502,
      );
    }
  }
}
