import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { type DriveAttachmentChanged, DriveAttachmentEvents } from '../drive-attachment.events';
import { EmbeddingService } from './embedding.service';
import { RagRepository } from './rag.repository';
import { RagIndexQueue } from './rag-index.queue';
import { errorMessage } from './rag-indexer.service';

/**
 * Keeps the index in step with attachments: attaching a file queues it,
 * removing its last attachment drops its passages. At startup with a key
 * set, files attached while RAG was off are queued once.
 */
@Injectable()
export class RagIndexScheduler implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RagIndexScheduler.name);
  private unsubscribe?: () => void;

  constructor(
    private readonly events: DriveAttachmentEvents,
    private readonly queue: RagIndexQueue,
    private readonly repo: RagRepository,
    private readonly embedder: EmbeddingService,
  ) {}

  onModuleInit(): void {
    this.unsubscribe = this.events.onChange((e) => {
      void this.handle(e);
    });
    this.logger.log(
      this.embedder.isEnabled()
        ? 'Drive RAG on: attached files are indexed for search'
        : 'Drive RAG off (no GEMINI_API_KEY)',
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.embedder.isEnabled()) return;
    try {
      const missing = await this.repo.attachedWithoutIndex();
      for (const { userId, driveFileId } of missing) await this.queue.enqueue(userId, driveFileId);
      if (missing.length > 0) {
        this.logger.log(`Queued ${String(missing.length)} attached file(s) not indexed yet`);
      }
    } catch (err) {
      this.logger.warn(`Couldn’t queue unindexed files: ${errorMessage(err)}`);
    }
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
  }

  /** Never throws: an attach must succeed even when Redis doesn't. */
  private async handle({ userId, driveFileId, change }: DriveAttachmentChanged): Promise<void> {
    try {
      if (change === 'attached') await this.queue.enqueue(userId, driveFileId);
      else await this.repo.pruneDetached(userId, driveFileId);
    } catch (err) {
      this.logger.warn(`Couldn’t update the search index for ${driveFileId}: ${errorMessage(err)}`);
    }
  }
}
