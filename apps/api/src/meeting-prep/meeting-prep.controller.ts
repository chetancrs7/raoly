import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type GenerateMeetingBriefInput,
  type MeetingBrief,
  type MeetingBriefLookup,
  type MeetingPrep,
  type MeetingPrepQuery,
  type UpcomingMeetingsResponse,
  type UpsertMeetingNotesInput,
  zGenerateMeetingBriefInput,
  zMeetingBrief,
  zMeetingBriefLookup,
  zMeetingPrep,
  zMeetingPrepQuery,
  zUpcomingMeetingsResponse,
  zUpsertMeetingNotesInput,
} from '@pm/shared';

import { CurrentUser } from '../auth';
import { zodBody, zodQuery } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiZodBody, ApiZodQuery, ApiZodResponse } from '../common/swagger';
import { MeetingBriefService } from './meeting-brief.service';
import { MeetingPrepService } from './meeting-prep.service';

/**
 * Meeting prep: your notes per calendar event, related open tasks, and an AI
 * brief. Reads the synced calendar, so without Google these are simply empty.
 */
@ApiTags('meeting-prep')
@ApiErrorResponses(401)
@Controller('meeting-prep')
export class MeetingPrepController {
  constructor(
    private readonly service: MeetingPrepService,
    private readonly briefs: MeetingBriefService,
  ) {}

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

  /** The saved AI brief (or null) and whether it's out of date. Never generates. */
  @Get('brief')
  @ApiOperation({
    operationId: 'getMeetingBrief',
    summary: 'The saved AI brief for an event, if any (never generates one)',
  })
  @ApiZodQuery(zMeetingPrepQuery)
  @ApiZodResponse({ status: 200, description: 'Saved brief', schema: zMeetingBriefLookup })
  @ApiErrorResponses(400, 404)
  getBrief(
    @CurrentUser('id') userId: string,
    @Query(zodQuery(zMeetingPrepQuery)) q: MeetingPrepQuery,
  ): Promise<MeetingBriefLookup> {
    return this.briefs.lookup(userId, q.calendarId, q.eventId);
  }

  /**
   * The saved brief if it's still good, else a new one (`regenerate` forces
   * it). The event, notes and tasks are read on the server.
   */
  @Post('brief')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'generateMeetingBrief',
    summary: 'Get or write the AI brief for a meeting',
  })
  @ApiZodBody(zGenerateMeetingBriefInput)
  @ApiZodResponse({ status: 200, description: 'Meeting brief', schema: zMeetingBrief })
  @ApiErrorResponses(400, 404, 409, 429, 502, 503)
  brief(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zGenerateMeetingBriefInput)) input: GenerateMeetingBriefInput,
  ): Promise<MeetingBrief> {
    return this.briefs.getOrGenerate(userId, input);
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
