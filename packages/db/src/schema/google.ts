import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';

/**
 * Google API access (Calendar, Tasks, Gmail, Drive), separate from
 * BetterAuth's sign-in `account` rows. One row per user: one Google account
 * can be connected for API access.
 *
 * Tokens are stored as plain text (v1 trade-off): the API and the database
 * live together, so anyone who can read this table can most likely read the
 * key that would decrypt it. Encryption at rest is later hardening.
 */
export const googleAccounts = pgTable(
  'google_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    accessToken: text('access_token').notNull(),
    refreshToken: text('refresh_token').notNull(),
    tokenExpiresAt: timestamp('token_expires_at', { withTimezone: true }).notNull(),
    scopes: text('scopes').array().notNull(),
    connectedAt: timestamp('connected_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('google_accounts_user_id_unique').on(t.userId),
    index('google_accounts_email_idx').on(t.email),
  ],
);

export type GoogleAccount = typeof googleAccounts.$inferSelect;
export type NewGoogleAccount = typeof googleAccounts.$inferInsert;
