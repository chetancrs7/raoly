import { index, integer, jsonb, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

import { projects } from './projects';

/** Per-component health ratios, e.g. `{ deadlineAdherence: 0.8, timeBudgetBurn: 0.6 }`. */
export type HealthComponents = Record<string, number>;

export const projectHealthSnapshots = pgTable(
  'project_health_snapshots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    score: integer('score').notNull(), // 0–100
    components: jsonb('components').$type<HealthComponents>().notNull(),
    snapshotAt: timestamp('snapshot_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('health_snapshots_project_id_idx').on(t.projectId),
    index('health_snapshots_snapshot_at_idx').on(t.snapshotAt),
  ],
);

export type ProjectHealthSnapshot = typeof projectHealthSnapshots.$inferSelect;
export type NewProjectHealthSnapshot = typeof projectHealthSnapshots.$inferInsert;
