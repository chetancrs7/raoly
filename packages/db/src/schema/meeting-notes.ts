import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';

export interface MeetingAttendeeSnapshot {
  email: string;
  displayName: string | null;
}

/**
 * Your prep notes for a calendar event. Keyed by (user, calendar, Google
 * event id): Google event ids are unique per calendar, not globally, and the
 * id survives the event being moved or renamed. The title, start and
 * attendees are copied at save time, so a note still reads naturally after
 * the event changes or leaves the synced window.
 */
export const meetingNotes = pgTable(
  'meeting_notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    calendarId: text('calendar_id').notNull(),
    eventId: text('event_id').notNull(),
    eventTitle: text('event_title').notNull(),
    eventStartAt: timestamp('event_start_at', { withTimezone: true }).notNull(),
    attendeesSnapshot: jsonb('attendees_snapshot')
      .$type<MeetingAttendeeSnapshot[]>()
      .notNull()
      .default([]),
    notes: text('notes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('meeting_notes_user_event_unique').on(t.userId, t.calendarId, t.eventId),
    index('meeting_notes_user_start_idx').on(t.userId, t.eventStartAt),
  ],
);

export type MeetingNotesRow = typeof meetingNotes.$inferSelect;
