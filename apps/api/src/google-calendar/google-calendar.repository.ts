import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  db,
  eq,
  type GoogleCalendarEventRow,
  googleCalendarEvents,
  googleCalendars,
  gt,
  lt,
  ne,
} from '@pm/db';
import type { CalendarEvent, UserCalendar } from '@pm/shared';

const DAY_MS = 24 * 60 * 60 * 1000;
export const UPCOMING_LIMIT = 5;
export const UPCOMING_DAYS = 14;

/** Reads the calendar mirror. Every query is scoped to one user; cancelled events never show. */
@Injectable()
export class GoogleCalendarRepository {
  /**
   * Events overlapping [from, to), by start. Overlap, not "starts inside":
   * a trip that began last week is still on this week's calendar. Every
   * synced calendar, or just `calendarId`.
   */
  async listRange(
    userId: string,
    from: Date,
    to: Date,
    calendarId?: string,
  ): Promise<CalendarEvent[]> {
    const rows = await db
      .select()
      .from(googleCalendarEvents)
      .where(
        and(
          eq(googleCalendarEvents.userId, userId),
          gt(googleCalendarEvents.endsAt, from),
          lt(googleCalendarEvents.startsAt, to),
          ne(googleCalendarEvents.status, 'cancelled'),
          calendarId ? eq(googleCalendarEvents.calendarId, calendarId) : undefined,
        ),
      )
      .orderBy(asc(googleCalendarEvents.startsAt), asc(googleCalendarEvents.summary));
    return rows.map(toEvent);
  }

  /** The user's calendars, primary first, then by name. */
  async listCalendars(userId: string): Promise<UserCalendar[]> {
    const rows = await db.select().from(googleCalendars).where(eq(googleCalendars.userId, userId));
    return rows
      .map((r) => ({
        calendarId: r.calendarId,
        summary: r.summary,
        description: r.description,
        backgroundColor: r.backgroundColor,
        foregroundColor: r.foregroundColor,
        primary: r.isPrimary,
        selected: r.selected,
      }))
      .sort((a, b) => Number(b.primary) - Number(a.primary) || a.summary.localeCompare(b.summary));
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

  /** One synced event by its Google id on one calendar (cancelled ones included), or null. */
  async findEvent(
    userId: string,
    calendarId: string,
    googleEventId: string,
  ): Promise<CalendarEvent | null> {
    const rows = await db
      .select()
      .from(googleCalendarEvents)
      .where(
        and(
          eq(googleCalendarEvents.userId, userId),
          eq(googleCalendarEvents.calendarId, calendarId),
          eq(googleCalendarEvents.googleEventId, googleEventId),
        ),
      )
      .limit(1);
    const row = rows.at(0);
    return row ? toEvent(row) : null;
  }

  /** The id of the user's primary calendar, once synced. */
  async primaryCalendarId(userId: string): Promise<string | null> {
    const rows = await db
      .select({ calendarId: googleCalendars.calendarId })
      .from(googleCalendars)
      .where(and(eq(googleCalendars.userId, userId), eq(googleCalendars.isPrimary, true)))
      .limit(1);
    return rows.at(0)?.calendarId ?? null;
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
    hangoutLink: row.hangoutLink,
    attendees: row.attendees ?? [],
    recurringEventId: row.recurringEventId,
    taskId: row.taskId,
    syncedAt: row.syncedAt.toISOString(),
  };
}
