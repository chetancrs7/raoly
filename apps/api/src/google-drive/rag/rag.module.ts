import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { OPENAPI_ONLY } from '../../openapi/mode';
import { GoogleDriveModule } from '../google-drive.module';
import { ContentExtractorService } from './content-extractor.service';
import { EmbeddingService } from './embedding.service';
import { RagController } from './rag.controller';
import { RagIndexProcessor } from './rag.processor';
import { RagRepository } from './rag.repository';
import { RAG_INDEX_QUEUE, RagIndexQueue } from './rag-index.queue';
import { RagIndexScheduler } from './rag-index.scheduler';
import { RagIndexerService } from './rag-indexer.service';
import { RagSearchService } from './rag-search.service';

/**
 * Drive RAG: attached Drive files read, split into passages, embedded with
 * Gemini and stored in pgvector for semantic search. Off without
 * GEMINI_API_KEY (search 503s; attaching still works). Depends on
 * GoogleDriveModule, never the other way: attachments reach it through
 * DriveAttachmentEvents. The queue, worker and scheduler are left out while
 * the OpenAPI spec is generated (no Redis there).
 */
@Module({
  imports: [
    GoogleDriveModule,
    ...(OPENAPI_ONLY ? [] : [BullModule.registerQueue({ name: RAG_INDEX_QUEUE })]),
  ],
  controllers: [RagController],
  providers: [
    EmbeddingService,
    ContentExtractorService,
    RagIndexerService,
    RagSearchService,
    RagRepository,
    RagIndexQueue,
    ...(OPENAPI_ONLY ? [] : [RagIndexProcessor, RagIndexScheduler]),
  ],
  // The AI chat grounds its answers in the same search.
  exports: [RagSearchService],
})
export class RagModule {}
