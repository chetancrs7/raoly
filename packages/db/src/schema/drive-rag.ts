import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { vector } from '../vector';
import { user } from './auth';

/** Gemini `gemini-embedding-001` asked for 768 dimensions. */
export const DRIVE_EMBEDDING_DIMENSIONS = 768;

/**
 * Drive RAG: one row per (user, Drive file) attached somewhere and read for
 * search. `status` goes pending → indexing → indexed | failed, so a failure
 * never looks like "not indexed yet". `indexed` with 0 chunks means there was
 * no text to read (an image, a video). Per user, because two people can
 * attach the same shared file and must only ever search their own index.
 */
export const driveFilesIndexed = pgTable(
  'drive_files_indexed',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    driveFileId: text('drive_file_id').notNull(),
    name: text('name').notNull(),
    mimeType: text('mime_type').notNull(),
    webViewLink: text('web_view_link'),
    lastModifiedAt: timestamp('last_modified_at', { withTimezone: true }),
    indexedAt: timestamp('indexed_at', { withTimezone: true }),
    status: text('status', { enum: ['pending', 'indexing', 'indexed', 'failed'] })
      .default('pending')
      .notNull(),
    error: text('error'),
    chunkCount: integer('chunk_count').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('drive_files_indexed_user_file_unique').on(t.userId, t.driveFileId),
    index('drive_files_indexed_status_idx').on(t.status),
  ],
);

/**
 * A file's text in ~500-character passages, each with its embedding.
 * Offsets are character positions in the extracted text. The HNSW index on
 * `embedding` (cosine) is added by hand in the migration; Drizzle can't
 * express it.
 */
export const driveChunks = pgTable(
  'drive_chunks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fileIndexId: uuid('file_index_id')
      .notNull()
      .references(() => driveFilesIndexed.id, { onDelete: 'cascade' }),
    chunkIndex: integer('chunk_index').notNull(),
    content: text('content').notNull(),
    embedding: vector('embedding', { dimensions: DRIVE_EMBEDDING_DIMENSIONS }).notNull(),
    startOffset: integer('start_offset').notNull(),
    endOffset: integer('end_offset').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('drive_chunks_file_chunk_unique').on(t.fileIndexId, t.chunkIndex),
    index('drive_chunks_file_index_id_idx').on(t.fileIndexId),
  ],
);

export type DriveFileIndexedRow = typeof driveFilesIndexed.$inferSelect;
export type DriveChunkRow = typeof driveChunks.$inferSelect;
