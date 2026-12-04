import { Injectable, Logger } from '@nestjs/common';
import { DRIVE_EMBEDDING_DIMENSIONS } from '@pm/db';

import { env } from '../../env';

/**
 * Gemini's embedding model. `text-embedding-004` was retired in January 2026;
 * `gemini-embedding-001` replaces it, asked for 768 dimensions (its native
 * size is 3072) to match `drive_chunks.embedding`.
 */
export const EMBEDDING_MODEL = 'gemini-embedding-001';
const BATCH_URL = `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:batchEmbedContents`;
/** batchEmbedContents takes up to 100 texts per call. */
const BATCH_SIZE = 100;
const TIMEOUT_MS = 30_000;

/** Passages get RETRIEVAL_DOCUMENT, search text RETRIEVAL_QUERY: the model embeds each for its role. */
export type EmbeddingRole = 'document' | 'query';

/** Gemini said no. `status` is its HTTP status (undefined: never reached it). */
export class EmbeddingError extends Error {
  constructor(
    message: string,
    readonly status: number | undefined,
  ) {
    super(message);
    this.name = 'EmbeddingError';
  }

  /** Worth retrying later (rate limits, Gemini having a bad minute)? */
  get transient(): boolean {
    return this.status === undefined || this.status === 429 || this.status >= 500;
  }
}

/**
 * Text → vectors via Gemini's REST API (one URL, no SDK). Enabled only when
 * GEMINI_API_KEY is set; the key goes in a header, never the URL (URLs end
 * up in logs). Vectors are scaled to length 1: below 3072 dimensions Gemini
 * doesn't normalise them, and cosine search wants them comparable.
 */
@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);

  isEnabled(): boolean {
    return Boolean(env.GEMINI_API_KEY);
  }

  /** In order, one vector per text; 100 texts per request. */
  async embedMany(texts: string[], role: EmbeddingRole, title?: string): Promise<number[][]> {
    if (texts.length === 0) return [];
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE);
      out.push(...(await this.embedBatch(batch, role, title)));
      this.logger.debug(`Embedded ${String(i + batch.length)}/${String(texts.length)}`);
    }
    return out;
  }

  async embedOne(text: string, role: EmbeddingRole): Promise<number[]> {
    const v = (await this.embedMany([text], role)).at(0);
    if (!v) throw new EmbeddingError('Gemini returned no embedding', 502);
    return v;
  }

  private async embedBatch(
    texts: string[],
    role: EmbeddingRole,
    title: string | undefined,
  ): Promise<number[][]> {
    const key = env.GEMINI_API_KEY;
    if (!key) throw new EmbeddingError('GEMINI_API_KEY isn’t set', 503);
    const taskType = role === 'document' ? 'RETRIEVAL_DOCUMENT' : 'RETRIEVAL_QUERY';
    const body = {
      requests: texts.map((text) => ({
        model: `models/${EMBEDDING_MODEL}`,
        content: { parts: [{ text }] },
        taskType,
        // A title only helps documents (and Gemini only accepts it for them).
        ...(role === 'document' && title ? { title } : {}),
        outputDimensionality: DRIVE_EMBEDDING_DIMENSIONS,
      })),
    };

    let res: Response;
    try {
      res = await fetch(BATCH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw new EmbeddingError(
        `Couldn’t reach Gemini: ${err instanceof Error ? err.message : String(err)}`,
        undefined,
      );
    }
    const data = (await res.json().catch(() => null)) as {
      embeddings?: { values?: number[] }[];
      error?: { message?: string };
    } | null;
    if (!res.ok) {
      const message = data?.error?.message ?? res.statusText;
      this.logger.warn(`Gemini embedding failed: ${String(res.status)} ${message.slice(0, 200)}`);
      throw new EmbeddingError(
        `Gemini embedding failed (${String(res.status)}): ${message}`,
        res.status,
      );
    }
    const embeddings = data?.embeddings ?? [];
    if (embeddings.length !== texts.length) {
      throw new EmbeddingError(
        `Expected ${String(texts.length)} embeddings from Gemini, got ${String(embeddings.length)}`,
        502,
      );
    }
    return embeddings.map((e) => {
      const values = e.values ?? [];
      if (values.length !== DRIVE_EMBEDDING_DIMENSIONS) {
        throw new EmbeddingError(
          `Gemini returned ${String(values.length)} dimensions, expected ${String(DRIVE_EMBEDDING_DIMENSIONS)}`,
          502,
        );
      }
      return normalise(values);
    });
  }
}

/** Scaled to length 1 (a zero vector stays as it is). */
export function normalise(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((sum, x) => sum + x * x, 0));
  return norm === 0 ? v : v.map((x) => x / norm);
}
