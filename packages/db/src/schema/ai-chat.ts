import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { user } from './auth';

/**
 * AI chat conversations, kept so a good answer can be found again. Deleting
 * a session deletes its messages; deleting the user deletes both.
 */
export const aiChatSessions = pgTable(
  'ai_chat_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).defaultNow().notNull(),
    messageCount: integer('message_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_chat_sessions_user_last_message_idx').on(t.userId, t.lastMessageAt)],
);

/**
 * One turn. `citations` (assistant only) are the Drive passages the reply was
 * given, numbered as in the text ([1] is the first). `interrupted` marks a
 * reply cut short by an error or a closed tab; what arrived is kept.
 */
export const aiChatMessages = pgTable(
  'ai_chat_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => aiChatSessions.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['user', 'assistant'] }).notNull(),
    content: text('content').notNull(),
    citations: jsonb('citations').$type<unknown[]>().default([]).notNull(),
    /** e.g. "gemini-2.5-flash"; null for the user's messages. */
    model: text('model'),
    interrupted: boolean('interrupted').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('ai_chat_messages_session_created_idx').on(t.sessionId, t.createdAt)],
);
