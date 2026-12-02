import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { user } from './auth';

export interface CalendarAttendeeRow {
  email: string;
  displayName: string | null;
  responseStatus: string;
}

/**
 * Local, read-only mirror of the user's primary Google Calendar, filled by
 * the calendar sync job. One row per event instance (recurring events come
 * expanded). (user_id, google_event_id) is unique: syncs upsert on it.
 *
 * All-day events: `starts_at`/`ends_at` are midnight UTC of their first day
 * and of the day after their last (Google's end date is exclusive). They
 * name days, not instants, so clients read their dates in UTC.
 */
export const googleCalendarEvents = pgTable(
  'google_calendar_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    googleEventId: text('google_event_id').notNull(),
    calendarId: text('calendar_id').notNull().default('primary'),
    summary: text('summary').notNull(),
    description: text('description'),
    location: text('location'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    isAllDay: boolean('is_all_day').default(false).notNull(),
    status: text('status', { enum: ['confirmed', 'tentative', 'cancelled'] }).notNull(),
    htmlLink: text('html_link'),
    attendees: jsonb('attendees').$type<CalendarAttendeeRow[]>(),
    recurringEventId: text('recurring_event_id'),
    syncedAt: timestamp('synced_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('gcal_events_user_event_unique').on(t.userId, t.googleEventId),
    index('gcal_events_user_starts_idx').on(t.userId, t.startsAt),
    index('gcal_events_status_idx').on(t.status),
  ],
);

export type GoogleCalendarEventRow = typeof googleCalendarEvents.$inferSelect;
export type NewGoogleCalendarEventRow = typeof googleCalendarEvents.$inferInsert;
