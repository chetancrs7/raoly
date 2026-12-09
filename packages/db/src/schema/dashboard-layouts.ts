import { jsonb, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';

/**
 * One saved dashboard layout per user (the primary key is the user): the
 * widgets in order, each shown or hidden. No row means the default layout;
 * Reset deletes the row rather than storing the default, so a user who
 * reset still gets widgets added later. Same shape as `DashboardLayout` in
 * @pm/shared.
 */
export const dashboardLayouts = pgTable('dashboard_layouts', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  layout: jsonb('layout').$type<{ widgets: { id: string; visible: boolean }[] }>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type DashboardLayoutRow = typeof dashboardLayouts.$inferSelect;
