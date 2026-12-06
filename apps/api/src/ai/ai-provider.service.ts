import { createGoogle, type GoogleProvider } from '@ai-sdk/google';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { AiStatus, ApiError } from '@pm/shared';
import type { LanguageModel } from 'ai';

import { env } from '../env';

export const DEFAULT_AI_MODEL = 'gemini-2.5-flash';

/**
 * Whether the AI features are on, and the Gemini model they use. On when
 * GEMINI_API_KEY is set, unless ENABLE_AI=false (the kill switch). The key is
 * the one Drive RAG uses; the kill switch leaves RAG search alone.
 */
@Injectable()
export class AiProviderService {
  private provider: GoogleProvider | null = null;

  status(): AiStatus {
    if (!env.GEMINI_API_KEY) {
      return { enabled: false, reason: 'GEMINI_API_KEY isn’t set', model: null };
    }
    if (env.ENABLE_AI === 'false') {
      return { enabled: false, reason: 'the ENABLE_AI=false kill switch is on', model: null };
    }
    return { enabled: true, reason: null, model: this.modelName() };
  }

  isEnabled(): boolean {
    return this.status().enabled;
  }

  modelName(): string {
    return env.AI_MODEL ?? DEFAULT_AI_MODEL;
  }

  /** 503 with the reason when AI is off. */
  assertEnabled(): void {
    const s = this.status();
    if (!s.enabled) {
      throw new ServiceUnavailableException({
        error: { code: 'INTERNAL', message: `AI is off: ${s.reason ?? 'unavailable'}` },
      } satisfies ApiError);
    }
  }

  /** The configured model. Throws when AI is off: check first. */
  model(): LanguageModel {
    this.assertEnabled();
    this.provider ??= createGoogle({ apiKey: env.GEMINI_API_KEY });
    return this.provider(this.modelName());
  }
}
