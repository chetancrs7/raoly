import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Optional } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { EmbeddingService } from './embedding.service';
import { RagRepository } from './rag.repository';

export const RAG_INDEX_QUEUE = 'rag-index';
export const INDEX_FILE_JOB = 'index-file';

export interface IndexFileJobData {
  userId: string;
  driveFileId: string;
}

/** Gemini 429s and Drive 5xx get time to clear: retries after ~5s, then ~10s. */
const JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: 100,
  removeOnFail: 50,
} as const;

/**
 * Queues a file for (re)indexing in the background and marks it pending, so
 * attaching returns at once. Does nothing while RAG is off. The queue is
 * missing only while the OpenAPI spec is generated (no Redis there).
 */
@Injectable()
export class RagIndexQueue {
  constructor(
    private readonly embedder: EmbeddingService,
    private readonly repo: RagRepository,
    @Optional() @InjectQueue(RAG_INDEX_QUEUE) private readonly queue?: Queue,
  ) {}

  /** False if RAG is off or the file isn't attached by this user. */
  async enqueue(userId: string, driveFileId: string): Promise<boolean> {
    if (!this.embedder.isEnabled() || !this.queue) return false;
    if (!(await this.repo.markPending(userId, driveFileId))) return false;
    await this.queue.add(
      INDEX_FILE_JOB,
      { userId, driveFileId } satisfies IndexFileJobData,
      JOB_OPTIONS,
    );
    return true;
  }
}
