import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  db,
  eq,
  type GoogleCalendarEventRow,
  googleCalendarEvents,
  gt,
  lt,
  ne,
} from '@pm/db';
import type { CalendarEvent } from '@pm/shared';

const DAY_MS = 24 * 60 * 60 * 1000;
export const UPCOMING_LIMIT = 5;
export const UPCOMING_DAYS = 14;

/** Reads the calendar mirror. Every query is scoped to one user; cancelled events never show. */
@Injectable()
export class GoogleCalendarRepository {
  /**
   * Events overlapping [from, to), by start. Overlap, not "starts inside":
   * a trip that began last week is still on this week's calendar.
   */
  async listRange(userId: string, from: Date, to: Date): Promise<CalendarEvent[]> {
    const rows = await db
      .select()
      .from(googleCalendarEvents)
      .where(
        and(
          eq(googleCalendarEvents.userId, userId),
          gt(googleCalendarEvents.endsAt, from),
          lt(googleCalendarEvents.startsAt, to),
          ne(googleCalendarEvents.status, 'cancelled'),
        ),
      )
      .orderBy(asc(googleCalendarEvents.startsAt), asc(googleCalendarEvents.summary));
    return rows.map(toEvent);
  }

  /**
   * The next events within 14 days, happening now included (it ends after
   * now, so it's still "what's next").
   */
  async listUpcoming(userId: string, now = new Date()): Promise<CalendarEvent[]> {
    const rows = await db
      .select()
      .from(googleCalendarEvents)
      .where(
        and(
          eq(googleCalendarEvents.userId, userId),
          gt(googleCalendarEvents.endsAt, now),
          lt(googleCalendarEvents.startsAt, new Date(now.getTime() + UPCOMING_DAYS * DAY_MS)),
          ne(googleCalendarEvents.status, 'cancelled'),
        ),
      )
      .orderBy(asc(googleCalendarEvents.startsAt), asc(googleCalendarEvents.summary))
      .limit(UPCOMING_LIMIT);
    return rows.map(toEvent);
  }
}

function toEvent(row: GoogleCalendarEventRow): CalendarEvent {
  return {
    id: row.id,
    googleEventId: row.googleEventId,
    calendarId: row.calendarId,
    summary: row.summary,
    description: row.description,
    location: row.location,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    isAllDay: row.isAllDay,
    status: row.status,
    htmlLink: row.htmlLink,
    attendees: row.attendees ?? [],
    recurringEventId: row.recurringEventId,
    syncedAt: row.syncedAt.toISOString(),
  };
}
