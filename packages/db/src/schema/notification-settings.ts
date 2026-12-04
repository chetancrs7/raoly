import { boolean, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';

/**
 * Settings → Notifications, one row per user once they change something.
 * No row means the defaults (the weekly digest on).
 */
export const notificationSettings = pgTable('notification_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  weeklyDigest: boolean('weekly_digest').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type NotificationSettingsRow = typeof notificationSettings.$inferSelect;
