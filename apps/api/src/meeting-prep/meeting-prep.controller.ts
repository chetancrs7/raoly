import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type MeetingPrep,
  type MeetingPrepQuery,
  type UpcomingMeetingsResponse,
  type UpsertMeetingNotesInput,
  zMeetingPrep,
  zMeetingPrepQuery,
  zUpcomingMeetingsResponse,
  zUpsertMeetingNotesInput,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody, zodQuery } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodBody, ApiZodQuery, ApiZodResponse } from '../common/swagger';
import { MeetingPrepService } from './meeting-prep.service';

/**
 * Meeting prep v1: your notes per calendar event, and related open tasks.
 * Reads the synced calendar, so without Google these are simply empty.
 */
@ApiTags('meeting-prep')
@ApiErrorResponses(401)
@Controller('meeting-prep')
export class MeetingPrepController {
  constructor(private readonly service: MeetingPrepService) {}

  @Get('upcoming')
  @ApiOperation({
    operationId: 'getUpcomingMeetingPreps',
    summary: 'Meetings starting in the next 24 hours, with prep status (for the dashboard)',
  })
  @ApiZodResponse({
    status: 200,
    description: 'Upcoming meetings',
    schema: zUpcomingMeetingsResponse,
  })
  upcoming(@CurrentUser('id') userId: string): Promise<UpcomingMeetingsResponse> {
    return this.service.listUpcoming(userId);
  }

  /** 404 when the event isn't synced and has no saved notes. */
  @Get()
  @ApiOperation({
    operationId: 'getMeetingPrep',
    summary: 'Prep for one event: your notes and related open tasks',
  })
  @ApiZodQuery(zMeetingPrepQuery)
  @ApiZodResponse({ status: 200, description: 'Meeting prep', schema: zMeetingPrep })
  @ApiErrorResponses(400, 404)
  getPrep(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zMeetingPrepQuery)) q: MeetingPrepQuery,
  ): Promise<MeetingPrep> {
    return this.service.getPrep(userId, q.calendarId, q.eventId);
  }

  @Post('notes')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'saveMeetingPrepNotes',
    summary: 'Save your prep notes for an event (replaces them; empty clears)',
  })
  @ApiZodBody(zUpsertMeetingNotesInput)
  @ApiZodResponse({ status: 204, description: 'Saved' })
  @ApiErrorResponses(400)
  async saveNotes(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zUpsertMeetingNotesInput)) input: UpsertMeetingNotesInput,
  ): Promise<void> {
    await this.service.saveNotes(userId, input);
  }
}
