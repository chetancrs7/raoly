import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { user } from './auth';

export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    entity: text('entity').notNull(), // 'time_entry' | 'task' | 'task_dependency' | 'project'
    // A uuid, or `<taskId>:<dependsOnTaskId>` for a dependency (text since 0018).
    entityId: text('entity_id').notNull(),
    action: text('action', {
      enum: ['create', 'update', 'delete', 'block', 'unblock'],
    }).notNull(),
    before: jsonb('before').$type<Record<string, unknown>>(), // null on create
    after: jsonb('after').$type<Record<string, unknown>>(), // null on delete
    // How the row reads ({ primaryLabel, secondaryLabel }), stored at write
    // time; null on rows written before 0018.
    context: jsonb('context').$type<{ primaryLabel: string; secondaryLabel: string | null }>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('audit_log_user_id_idx').on(t.userId),
    index('audit_log_entity_idx').on(t.entity, t.entityId),
    index('audit_log_created_at_idx').on(t.createdAt),
  ],
);

export type AuditLogEntry = typeof auditLog.$inferSelect;
export type NewAuditLogEntry = typeof auditLog.$inferInsert;
