import { HttpException, Injectable, Logger } from '@nestjs/common';
import { DRIVE_FOLDER_MIME } from '@pm/shared';

import { googleStatus } from '../../google/google-errors';
import { FileTooLargeError, GoogleDriveService } from '../google-drive.service';
import { chunkText } from './chunker';
import { ContentExtractorService } from './content-extractor.service';
import { EmbeddingError, EmbeddingService } from './embedding.service';
import { RagRepository } from './rag.repository';

export type IndexOutcome =
  { result: 'indexed'; chunkCount: number } | { result: 'skipped'; reason: string };

/** A readable message from anything thrown (our HttpExceptions carry `{ error: { message } }`). */
export function errorMessage(err: unknown): string {
  if (err instanceof HttpException) {
    const body = err.getResponse() as { error?: { message?: string } } | string;
    if (typeof body === 'object' && body.error?.message) return body.error.message;
  }
  return err instanceof Error ? err.message : String(err);
}

/**
 * Will trying again later help? Yes for rate limits, timeouts and Google or
 * Gemini having a bad minute; no for missing access, a file that's gone or
 * too big, a broken PDF, or Gemini refusing the request itself.
 */
export function isTransient(err: unknown): boolean {
  if (err instanceof EmbeddingError) return err.transient;
  if (err instanceof FileTooLargeError) return false;
  if (err instanceof HttpException) {
    const status = err.getStatus();
    return status === 429 || status >= 500;
  }
  const status = googleStatus(err);
  if (status !== undefined) return status === 429 || status >= 500;
  // pdf-parse and mammoth throw on files they can't read: the same file will fail again.
  const name = err instanceof Error ? err.name : '';
  if (/PDF|Password|Format/i.test(name)) return false;
  return true;
}

/**
 * Drive file → searchable passages: fresh metadata from Drive, its text,
 * ~500-character passages, Gemini embeddings (100 per call), stored in place
 * of any earlier ones. The row always ends `indexed` or `failed`: no text
 * to read is `indexed` with 0 passages, not a failure.
 */
@Injectable()
export class RagIndexerService {
  private readonly logger = new Logger(RagIndexerService.name);

  constructor(
    private readonly drive: GoogleDriveService,
    private readonly extractor: ContentExtractorService,
    private readonly embedder: EmbeddingService,
    private readonly repo: RagRepository,
  ) {}

  async indexFile(userId: string, driveFileId: string): Promise<IndexOutcome> {
    if (!this.embedder.isEnabled()) return { result: 'skipped', reason: 'RAG is off' };
    // Only files attached to one of the user's projects or tasks are read.
    if (!(await this.repo.isAttached(userId, driveFileId))) {
      await this.repo.pruneDetached(userId, driveFileId);
      return { result: 'skipped', reason: 'no longer attached' };
    }

    let file;
    try {
      await this.drive.requireAccess(userId);
      file = await this.drive.getFile(userId, driveFileId);
    } catch (err) {
      await this.repo.markFailedByFile(userId, driveFileId, errorMessage(err));
      throw err;
    }
    const mimeType = file.mimeType ?? 'application/octet-stream';
    const fileIndexId = await this.repo.startIndexing(userId, driveFileId, {
      name: file.name ?? '(untitled)',
      mimeType,
      webViewLink: file.webViewLink ?? null,
      lastModifiedAt: file.modifiedTime ? new Date(file.modifiedTime) : null,
    });

    try {
      if (mimeType === DRIVE_FOLDER_MIME) throw new FolderError();
      const extracted = await this.extractor.extract(userId, { id: driveFileId, mimeType });
      const chunks = extracted ? chunkText(extracted.text) : [];
      if (chunks.length === 0) {
        await this.repo.replaceChunks(fileIndexId, []);
        this.logger.log(
          `No extractable text in ${driveFileId} (${mimeType}): indexed with 0 chunks`,
        );
        return { result: 'indexed', chunkCount: 0 };
      }
      if (extracted?.truncated) {
        this.logger.warn(
          `${driveFileId} is long: only its first ${String(extracted.text.length)} characters are indexed`,
        );
      }
      const embeddings = await this.embedder.embedMany(
        chunks.map((c) => c.content),
        'document',
        file.name,
      );
      await this.repo.replaceChunks(
        fileIndexId,
        chunks.map((c, i) => {
          const embedding = embeddings.at(i);
          if (!embedding) throw new Error('Embedding count mismatch');
          return { ...c, embedding };
        }),
      );
      this.logger.log(
        `Indexed ${driveFileId}: ${String(chunks.length)} chunks (${String(extracted?.wordCount ?? 0)} words)`,
      );
      return { result: 'indexed', chunkCount: chunks.length };
    } catch (err) {
      const message = errorMessage(err);
      this.logger.warn(`Indexing ${driveFileId} failed: ${message}`);
      await this.repo.markFailed(fileIndexId, message);
      throw err;
    }
  }
}

class FolderError extends Error {
  constructor() {
    super('That’s a folder: attach the files inside it instead');
    this.name = 'FormatError';
  }
}
