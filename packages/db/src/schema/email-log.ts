import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';

/**
 * One row per email Gmail accepted, as proof it went out: the client only
 * sees that the API answered, not what Google did. `kind` is a text enum
 * (not a Postgres enum) so new kinds need no migration.
 */
export const emailLog = pgTable(
  'email_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    to: text('to').notNull(),
    subject: text('subject').notNull(),
    /** Gmail's message id (users.messages.send). */
    providerMessageId: text('provider_message_id').notNull(),
    kind: text('kind', { enum: ['test', 'digest', 'reminder', 'meeting-prep', 'other'] })
      .notNull()
      .default('other'),
    sentAt: timestamp('sent_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('email_log_user_sent_at_idx').on(t.userId, t.sentAt)],
);

export type EmailLogRow = typeof emailLog.$inferSelect;
