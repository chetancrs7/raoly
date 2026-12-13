import { boolean, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';

/**
 * Per-user preferences (Settings → Notifications and Idle detection), one
 * row once the user changes something; no row means every default. The
 * defaults are the behaviour from before the table existed: the digest on,
 * Sundays at 18:00, in the zone the browser reports.
 *
 * Ranges (day 1–7, hour 0–23, the idle thresholds) are checked by
 * zUpdatePreferencesInput in @pm/shared, the only writer; no CHECKs here.
 */
export const userPreferences = pgTable('user_preferences', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  /** An IANA zone pinned for the digest; null = follow the browser (the default). */
  timezone: text('timezone'),
  digestEnabled: boolean('digest_enabled').notNull().default(true),
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  digestDay: integer('digest_day').notNull().default(7),
  /** Local hour, 0–23. */
  digestHour: integer('digest_hour').notNull().default(18),
  /** Stored for the overdue-task reminders to come; nothing sends them yet. */
  taskRemindersEnabled: boolean('task_reminders_enabled').notNull().default(true),
  idleDetectionEnabled: boolean('idle_detection_enabled').notNull().default(true),
  idleDetectionThresholdMinutes: integer('idle_detection_threshold_minutes').notNull().default(15),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type UserPreferencesRow = typeof userPreferences.$inferSelect;
