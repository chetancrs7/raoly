import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { user } from './auth';

/**
 * A named set of a page's URL filters (`route` + `query`). Loading one just
 * navigates to that page with those params; results are never stored.
 *
 * - `query` mirrors URLSearchParams (one string per key), so new filters
 *   need no migration.
 * - `route`'s enum lives in TypeScript only (text column), so adding a page
 *   is a shared-schema change.
 * - `icon` is reserved and always null in v1.
 * - `position` is append-only per (user, route); there's no reorder yet.
 */
export const savedViews = pgTable(
  'saved_views',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    route: text('route', { enum: ['tasks', 'time'] }).notNull(),
    name: text('name').notNull(),
    query: jsonb('query').$type<Record<string, string>>().notNull(),
    icon: text('icon'),
    pinned: boolean('pinned').notNull().default(false),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    // Names identify views: unique per page. Also serves lookups by (user, route).
    uniqueIndex('saved_views_user_route_name_unique').on(t.userId, t.route, t.name),
    index('saved_views_user_pinned_idx').on(t.userId, t.pinned),
  ],
);

export type SavedViewRow = typeof savedViews.$inferSelect;
