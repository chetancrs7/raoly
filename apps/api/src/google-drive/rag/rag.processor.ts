import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';

import { INDEX_FILE_JOB, type IndexFileJobData, RAG_INDEX_QUEUE } from './rag-index.queue';
import { errorMessage, isTransient, RagIndexerService } from './rag-indexer.service';

/**
 * Indexes one attached file per job, two at a time: embedding is network
 * bound, and two keeps well inside Gemini's free-tier rate. Failures worth
 * retrying are retried (3 attempts, backing off); the rest stop at once,
 * with the file marked failed and why.
 */
@Processor(RAG_INDEX_QUEUE, { concurrency: 2 })
export class RagIndexProcessor extends WorkerHost {
  private readonly logger = new Logger(RagIndexProcessor.name);

  constructor(private readonly indexer: RagIndexerService) {
    super();
  }

  async process(job: Job<IndexFileJobData>): Promise<void> {
    if (job.name !== INDEX_FILE_JOB) {
      this.logger.warn(`Unknown job "${job.name}" ignored`);
      return;
    }
    const { userId, driveFileId } = job.data;
    try {
      const outcome = await this.indexer.indexFile(userId, driveFileId);
      if (outcome.result === 'skipped') {
        this.logger.debug(`Skipped ${driveFileId}: ${outcome.reason}`);
      }
    } catch (err) {
      const message = errorMessage(err);
      if (!isTransient(err)) throw new UnrecoverableError(message);
      this.logger.warn(
        `Index job for ${driveFileId} failed (attempt ${String(job.attemptsMade + 1)} of ${String(job.opts.attempts ?? 1)}): ${message}`,
      );
      throw err;
    }
  }
}
