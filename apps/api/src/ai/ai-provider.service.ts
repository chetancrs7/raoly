import { createGoogle, type GoogleProvider } from '@ai-sdk/google';
import { createOpenAICompatible, type OpenAICompatibleProvider } from '@ai-sdk/openai-compatible';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { AiProvider, AiStatus, ApiError } from '@pm/shared';
import type { LanguageModel } from 'ai';

import { env } from '../env';

export const DEFAULT_AI_MODEL = 'gemini-2.5-flash';
export const DEFAULT_VLLM_MODEL = 'Qwen/Qwen2.5-7B-Instruct';

/**
 * Whether the AI features are on, and the model behind them. Every feature
 * (chat, task parsing, the digest's reflection, meeting briefs) asks this
 * service for a `LanguageModel` and never knows which provider it is:
 * AI_PROVIDER switches all of them at once.
 *
 * - `google` (default): Gemini, on when GEMINI_API_KEY is set. Model AI_MODEL.
 * - `vllm`: any OpenAI-compatible server at VLLM_BASE_URL (vLLM, Ollama, LM
 *   Studio, …), on when the URL is set. Model VLLM_MODEL.
 *
 * ENABLE_AI=false turns them all off. Drive RAG's embeddings stay on Gemini.
 */
@Injectable()
export class AiProviderService {
  private google: GoogleProvider | null = null;
  private vllm: OpenAICompatibleProvider | null = null;

  provider(): AiProvider {
    return env.AI_PROVIDER;
  }

  status(): AiStatus {
    const provider = this.provider();
    const off = (reason: string): AiStatus => ({ enabled: false, reason, model: null, provider });
    if (env.ENABLE_AI === 'false') return off('the ENABLE_AI=false kill switch is on');
    if (provider === 'vllm' && !env.VLLM_BASE_URL) return off('VLLM_BASE_URL isn’t set');
    if (provider === 'google' && !env.GEMINI_API_KEY) return off('GEMINI_API_KEY isn’t set');
    return { enabled: true, reason: null, model: this.modelName(), provider };
  }

  isEnabled(): boolean {
    return this.status().enabled;
  }

  modelName(): string {
    return this.provider() === 'vllm'
      ? (env.VLLM_MODEL ?? DEFAULT_VLLM_MODEL)
      : (env.AI_MODEL ?? DEFAULT_AI_MODEL);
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
    if (this.provider() === 'vllm') {
      this.vllm ??= createOpenAICompatible({
        name: 'vllm',
        baseURL: env.VLLM_BASE_URL ?? '',
        // Self-hosted servers often have no auth; a placeholder is ignored then.
        apiKey: env.VLLM_API_KEY ?? 'not-needed',
        // vLLM honours response_format json_schema: task parsing and briefs
        // get schema-constrained output, as with Gemini.
        supportsStructuredOutputs: true,
        includeUsage: true,
      });
      return this.vllm.chatModel(this.modelName());
    }
    this.google ??= createGoogle({ apiKey: env.GEMINI_API_KEY });
    return this.google(this.modelName());
  }
}
