import { Injectable } from '@nestjs/common';
import { and, count, db, desc, driveChunks, driveFilesIndexed, eq, type SQL, sql } from '@pm/db';
import type { RagSearchChunk, RagStatus } from '@pm/shared';

import type { Chunk } from './chunker';

/** What the indexer learnt about the file from Drive. */
export interface IndexedFileMeta {
  name: string;
  mimeType: string;
  webViewLink: string | null;
  lastModifiedAt: Date | null;
}

/**
 * True while (user, Drive file) is attached to one of that user's projects
 * or tasks. Index rows outlive nothing else: detaching (or deleting the
 * project/task) makes the file's passages unsearchable and they are pruned.
 */
function attachedSql(userId: SQL | string, driveFileId: SQL | string): SQL {
  return sql`(
    exists (select 1 from project_files pf join projects p on p.id = pf.project_id
            where p.user_id = ${userId} and pf.drive_file_id = ${driveFileId})
    or exists (select 1 from task_files tf join tasks t on t.id = tf.task_id
               where t.user_id = ${userId} and tf.drive_file_id = ${driveFileId})
  )`;
}

const attachedRow = attachedSql(
  sql`${driveFilesIndexed.userId}`,
  sql`${driveFilesIndexed.driveFileId}`,
);

/** `drive_files_indexed` and `drive_chunks`. Every read is one user's. */
@Injectable()
export class RagRepository {
  async isAttached(userId: string, driveFileId: string): Promise<boolean> {
    const rows = await db.execute<{ attached: boolean }>(
      sql`select ${attachedSql(userId, driveFileId)} as attached`,
    );
    return rows.at(0)?.attached ?? false;
  }

  /**
   * Waiting to be read. Creates the row from the attachment's snapshot (name,
   * type) if there's none yet, so the file shows as pending right away.
   * False if the file isn't attached anywhere (nothing written).
   */
  async markPending(userId: string, driveFileId: string): Promise<boolean> {
    const rows = await db.execute<{ id: string }>(sql`
      insert into drive_files_indexed (user_id, drive_file_id, name, mime_type, web_view_link, status)
      select ${userId}, a.drive_file_id, a.name, a.mime_type, a.web_view_link, 'pending'
      from (
        select pf.drive_file_id, pf.name, pf.mime_type, pf.web_view_link, pf.added_at
        from project_files pf join projects p on p.id = pf.project_id
        where p.user_id = ${userId} and pf.drive_file_id = ${driveFileId}
        union all
        select tf.drive_file_id, tf.name, tf.mime_type, tf.web_view_link, tf.added_at
        from task_files tf join tasks t on t.id = tf.task_id
        where t.user_id = ${userId} and tf.drive_file_id = ${driveFileId}
        order by added_at desc
        limit 1
      ) a
      on conflict (user_id, drive_file_id)
      do update set status = 'pending', error = null, updated_at = now()
      returning id
    `);
    return rows.length > 0;
  }

  /** Being read now, with Drive's current name and type. Returns the row id. */
  async startIndexing(userId: string, driveFileId: string, meta: IndexedFileMeta): Promise<string> {
    const values = { ...meta, status: 'indexing' as const, error: null, updatedAt: new Date() };
    const rows = await db
      .insert(driveFilesIndexed)
      .values({ userId, driveFileId, ...values })
      .onConflictDoUpdate({
        target: [driveFilesIndexed.userId, driveFilesIndexed.driveFileId],
        set: values,
      })
      .returning({ id: driveFilesIndexed.id });
    const row = rows.at(0);
    if (!row) throw new Error('Upsert returned no row');
    return row.id;
  }

  /** The file's passages, replacing any earlier ones, and the file marked indexed. One transaction. */
  async replaceChunks(
    fileIndexId: string,
    chunks: (Chunk & { embedding: number[] })[],
  ): Promise<void> {
    await db.transaction(async (tx) => {
      await tx.delete(driveChunks).where(eq(driveChunks.fileIndexId, fileIndexId));
      if (chunks.length > 0) {
        // A few hundred rows of 768 numbers each: insert in slices.
        for (let i = 0; i < chunks.length; i += 100) {
          await tx.insert(driveChunks).values(
            chunks.slice(i, i + 100).map((c, j) => ({
              fileIndexId,
              chunkIndex: i + j,
              content: c.content,
              embedding: c.embedding,
              startOffset: c.startOffset,
              endOffset: c.endOffset,
            })),
          );
        }
      }
      const now = new Date();
      await tx
        .update(driveFilesIndexed)
        .set({
          status: 'indexed',
          chunkCount: chunks.length,
          indexedAt: now,
          updatedAt: now,
          error: null,
        })
        .where(eq(driveFilesIndexed.id, fileIndexId));
    });
  }

  /** Earlier passages are kept (still searchable) until a later run succeeds. */
  async markFailed(fileIndexId: string, error: string): Promise<void> {
    await db
      .update(driveFilesIndexed)
      .set({ status: 'failed', error: error.slice(0, 500), updatedAt: new Date() })
      .where(eq(driveFilesIndexed.id, fileIndexId));
  }

  /** Same, by Drive id: for failures before the row was (re)started. */
  async markFailedByFile(userId: string, driveFileId: string, error: string): Promise<void> {
    await db
      .update(driveFilesIndexed)
      .set({ status: 'failed', error: error.slice(0, 500), updatedAt: new Date() })
      .where(
        and(eq(driveFilesIndexed.userId, userId), eq(driveFilesIndexed.driveFileId, driveFileId)),
      );
  }

  /** Drops a user's index rows (and their passages) for files no longer attached anywhere. */
  async pruneDetached(userId: string, driveFileId?: string): Promise<number> {
    const rows = await db
      .delete(driveFilesIndexed)
      .where(
        and(
          eq(driveFilesIndexed.userId, userId),
          driveFileId ? eq(driveFilesIndexed.driveFileId, driveFileId) : undefined,
          sql`not ${attachedRow}`,
        ),
      )
      .returning({ id: driveFilesIndexed.id });
    return rows.length;
  }

  /** Attached files (any user) never queued for indexing: for the catch-up after the key is set. */
  async attachedWithoutIndex(): Promise<{ userId: string; driveFileId: string }[]> {
    const rows = await db.execute<{ user_id: string; drive_file_id: string }>(sql`
      select distinct a.user_id, a.drive_file_id from (
        select p.user_id, pf.drive_file_id from project_files pf join projects p on p.id = pf.project_id
        union
        select t.user_id, tf.drive_file_id from task_files tf join tasks t on t.id = tf.task_id
      ) a
      where not exists (
        select 1 from drive_files_indexed d
        where d.user_id = a.user_id and d.drive_file_id = a.drive_file_id
      )
    `);
    return rows.map((r) => ({ userId: r.user_id, driveFileId: r.drive_file_id }));
  }

  /**
   * Cosine kNN over one user's passages (`<=>` is cosine distance; score =
   * 1 − distance). The HNSW index finds candidates and the user/file/score
   * conditions filter them; pgvector's iterative scan keeps looking when
   * filtering leaves fewer than `limit` (relaxed order, so re-sorted here).
   * Past ~100k passages, pre-filter in a subquery instead.
   */
  async search(params: {
    userId: string;
    queryEmbedding: number[];
    limit: number;
    minScore: number;
    driveFileId?: string;
  }): Promise<RagSearchChunk[]> {
    const vec = `[${params.queryEmbedding.join(',')}]`;
    const distance = sql`${driveChunks.embedding} <=> ${vec}::vector`;
    const score = sql<number>`1 - (${distance})`;
    const rows = await db.transaction(async (tx) => {
      await tx.execute(sql`set local hnsw.iterative_scan = relaxed_order`);
      return tx
        .select({
          chunkId: driveChunks.id,
          content: driveChunks.content,
          chunkIndex: driveChunks.chunkIndex,
          score,
          driveFileId: driveFilesIndexed.driveFileId,
          fileName: driveFilesIndexed.name,
          mimeType: driveFilesIndexed.mimeType,
          webViewLink: driveFilesIndexed.webViewLink,
        })
        .from(driveChunks)
        .innerJoin(driveFilesIndexed, eq(driveFilesIndexed.id, driveChunks.fileIndexId))
        .where(
          and(
            eq(driveFilesIndexed.userId, params.userId),
            params.driveFileId ? eq(driveFilesIndexed.driveFileId, params.driveFileId) : undefined,
            sql`${score} >= ${params.minScore}`,
          ),
        )
        .orderBy(distance)
        .limit(params.limit);
    });
    return rows
      .map((r) => ({ ...r, score: Math.min(1, Math.max(0, r.score)) }))
      .sort((a, b) => b.score - a.score);
  }

  async status(userId: string): Promise<Omit<RagStatus, 'enabled'>> {
    const mine = eq(driveFilesIndexed.userId, userId);
    const [files, chunks, last, failed] = await Promise.all([
      db
        .select({ status: driveFilesIndexed.status, n: count() })
        .from(driveFilesIndexed)
        .where(mine)
        .groupBy(driveFilesIndexed.status),
      db
        .select({ n: count() })
        .from(driveChunks)
        .innerJoin(driveFilesIndexed, eq(driveFilesIndexed.id, driveChunks.fileIndexId))
        .where(mine),
      db
        .select({ at: driveFilesIndexed.indexedAt })
        .from(driveFilesIndexed)
        .where(and(mine, sql`${driveFilesIndexed.indexedAt} is not null`))
        .orderBy(desc(driveFilesIndexed.indexedAt))
        .limit(1),
      db
        .select({
          driveFileId: driveFilesIndexed.driveFileId,
          name: driveFilesIndexed.name,
          error: driveFilesIndexed.error,
          at: driveFilesIndexed.updatedAt,
        })
        .from(driveFilesIndexed)
        .where(and(mine, eq(driveFilesIndexed.status, 'failed')))
        .orderBy(desc(driveFilesIndexed.updatedAt)),
    ]);
    const byStatus = (...s: string[]) =>
      files.filter((f) => s.includes(f.status)).reduce((sum, f) => sum + f.n, 0);
    return {
      indexedFileCount: byStatus('indexed'),
      pendingFileCount: byStatus('pending', 'indexing'),
      totalChunkCount: chunks.at(0)?.n ?? 0,
      lastIndexedAt: last[0]?.at?.toISOString() ?? null,
      failedFiles: failed.map((f) => ({ ...f, at: f.at.toISOString() })),
    };
  }
}
