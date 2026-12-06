import { jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';

/** What the model produced, plus the context shown with it. */
export interface MeetingBriefPayload {
  summary: string;
  openQuestions: string[];
  suggestedAgenda: string[];
  relatedDocs: {
    fileName: string;
    driveFileId: string;
    webViewLink: string | null;
    chunkId: string;
    snippet: string;
    score: number;
  }[];
  topRelatedTasks: {
    id: string;
    title: string;
    status: string;
    priority: string;
    reason: string;
  }[];
  confidence: number;
}

/**
 * One AI brief per (user, calendar, event), replaced when regenerated. Reused
 * for a week unless the event moves (`event_start_at` is the start it was
 * made for). `model` and `provider` record what wrote it: the same model id
 * can run on different providers.
 */
export const meetingBriefs = pgTable(
  'meeting_briefs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    calendarId: text('calendar_id').notNull(),
    eventId: text('event_id').notNull(),
    eventTitle: text('event_title').notNull(),
    eventStartAt: timestamp('event_start_at', { withTimezone: true }).notNull(),
    payload: jsonb('payload').$type<MeetingBriefPayload>().notNull(),
    model: text('model').notNull(),
    provider: text('provider', { enum: ['google', 'vllm'] }).notNull(),
    generatedAt: timestamp('generated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    // Also serves lookups by user.
    uniqueIndex('meeting_briefs_user_event_unique').on(t.userId, t.calendarId, t.eventId),
  ],
);
