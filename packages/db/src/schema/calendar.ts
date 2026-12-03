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
 * Local, read-only mirror of the user's Google Calendar events, filled by
 * the calendar sync job: every calendar the user shows in Google. One row per
 * event instance (recurring events come expanded). (user_id, calendar_id,
 * google_event_id) is unique: syncs upsert on it.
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
    hangoutLink: text('hangout_link'),
    attendees: jsonb('attendees').$type<CalendarAttendeeRow[]>(),
    recurringEventId: text('recurring_event_id'),
    // Set on time blocks Raoly created (extendedProperties.private.raolyTaskId).
    taskId: text('task_id'),
    syncedAt: timestamp('synced_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    // Event ids are unique per calendar, not across them: an invite can be on two.
    uniqueIndex('gcal_events_user_calendar_event_unique').on(
      t.userId,
      t.calendarId,
      t.googleEventId,
    ),
    index('gcal_events_user_starts_idx').on(t.userId, t.startsAt),
    index('gcal_events_status_idx').on(t.status),
  ],
);

export type GoogleCalendarEventRow = typeof googleCalendarEvents.$inferSelect;
export type NewGoogleCalendarEventRow = typeof googleCalendarEvents.$inferInsert;

/**
 * The user's Google calendars (Google's calendarList), for the filter and the
 * colours. Only calendars the user shows in Google ("selected") have their
 * events synced. (user_id, calendar_id) is unique.
 */
export const googleCalendars = pgTable(
  'google_calendars',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    calendarId: text('calendar_id').notNull(),
    summary: text('summary').notNull(),
    description: text('description'),
    backgroundColor: text('background_color'),
    foregroundColor: text('foreground_color'),
    isPrimary: boolean('is_primary').default(false).notNull(),
    selected: boolean('selected').default(true).notNull(),
    syncedAt: timestamp('synced_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('google_calendars_user_calendar_unique').on(t.userId, t.calendarId)],
);

export type GoogleCalendarRow = typeof googleCalendars.$inferSelect;
export type NewGoogleCalendarRow = typeof googleCalendars.$inferInsert;
