import { Injectable, NotFoundException } from '@nestjs/common';
import {
  type ApiError,
  type CalendarEvent,
  type MeetingAttendee,
  type MeetingPrep,
  UPCOMING_MEETINGS_HOURS,
  type UpcomingMeeting,
  type UpcomingMeetingsResponse,
  type UpsertMeetingNotesInput,
} from '@pm/shared';

import { GoogleCalendarRepository } from '../google-calendar';
import { MeetingPrepRepository, notesKey } from './meeting-prep.repository';
import { relatedTasks } from './related-tasks';

const HOUR_MS = 60 * 60 * 1000;

/** A meeting: a timed event with someone else on it (solo blocks and all-day events need no prep). */
export function isMeeting(event: CalendarEvent): boolean {
  return !event.isAllDay && event.attendees.length > 0;
}

const toAttendees = (event: CalendarEvent): MeetingAttendee[] =>
  event.attendees.map((a) => ({ email: a.email, displayName: a.displayName }));

/**
 * Meeting prep v1: your notes per event, and open tasks that look related.
 * Events come from the calendar mirror (synced every 15 minutes and on Sync
 * now), like the rest of the calendar; no call to Google here. No AI.
 */
@Injectable()
export class MeetingPrepService {
  constructor(
    private readonly repo: MeetingPrepRepository,
    private readonly calendar: GoogleCalendarRepository,
  ) {}

  /**
   * Prep for one event. The synced event gives the current title, start and
   * attendees; if it's gone (deleted, or out of the synced window), the
   * snapshot saved with the notes stands in. 404 when there's neither.
   */
  async getPrep(userId: string, calendarIdIn: string, eventId: string): Promise<MeetingPrep> {
    const calendarId = await this.resolveCalendar(userId, calendarIdIn);
    const [event, notes] = await Promise.all([
      this.calendar.findEvent(userId, calendarId, eventId),
      this.repo.findNotes(userId, calendarId, eventId),
    ]);
    const live = event && event.status !== 'cancelled' ? event : null;
    if (!live && !notes) {
      throw new NotFoundException({
        error: { code: 'NOT_FOUND', message: 'No such event in your synced calendar' },
      } satisfies ApiError);
    }

    const eventTitle = live?.summary ?? notes?.eventTitle ?? '';
    const tasks = await this.repo.openTasks(userId);
    return {
      eventId,
      calendarId,
      eventTitle,
      eventStartAt: live?.startsAt ?? notes?.eventStartAt.toISOString() ?? new Date().toISOString(),
      attendees: live ? toAttendees(live) : (notes?.attendeesSnapshot ?? []),
      notes: notes?.notes ?? '',
      notesUpdatedAt: notes?.updatedAt.toISOString() ?? null,
      relatedTasks: relatedTasks(eventTitle, tasks),
    };
  }

  /**
   * Save the notes (empty is fine: it clears them). The snapshot is taken from
   * the synced event when Raoly has it, else from what the client sent.
   */
  async saveNotes(userId: string, input: UpsertMeetingNotesInput): Promise<void> {
    const calendarId = await this.resolveCalendar(userId, input.calendarId);
    const event = await this.calendar.findEvent(userId, calendarId, input.eventId);
    await this.repo.upsertNotes({
      userId,
      calendarId,
      eventId: input.eventId,
      eventTitle: event?.summary ?? input.eventTitle,
      eventStartAt: new Date(event?.startsAt ?? input.eventStartAt),
      attendees: event ? toAttendees(event) : input.attendees,
      notes: input.notes,
    });
  }

  /**
   * Meetings starting in the next 24 hours (not ones already under way), by
   * start, with whether you've written prep and how many related tasks there
   * are. Empty without a synced calendar.
   */
  async listUpcoming(userId: string, now = new Date()): Promise<UpcomingMeetingsResponse> {
    const to = new Date(now.getTime() + UPCOMING_MEETINGS_HOURS * HOUR_MS);
    const events = (await this.calendar.listRange(userId, now, to)).filter(
      (e) => isMeeting(e) && new Date(e.startsAt) >= now && new Date(e.startsAt) < to,
    );
    if (events.length === 0) return { meetings: [] };

    const [notes, tasks] = await Promise.all([
      this.repo.findNotesFor(
        userId,
        events.map((e) => ({ calendarId: e.calendarId, eventId: e.googleEventId })),
      ),
      this.repo.openTasks(userId),
    ]);

    const meetings: UpcomingMeeting[] = events.map((e) => ({
      eventId: e.googleEventId,
      calendarId: e.calendarId,
      eventTitle: e.summary,
      eventStartAt: e.startsAt,
      eventEndAt: e.endsAt,
      attendeeCount: e.attendees.length,
      hasNotes: (notes.get(notesKey(e.calendarId, e.googleEventId))?.notes.trim() ?? '') !== '',
      relatedTaskCount: relatedTasks(e.summary, tasks).length,
    }));
    return { meetings };
  }

  /** `primary` means the user's primary calendar (its real id once synced). */
  private async resolveCalendar(userId: string, calendarId: string): Promise<string> {
    if (calendarId !== 'primary') return calendarId;
    return (await this.calendar.primaryCalendarId(userId)) ?? calendarId;
  }
}
