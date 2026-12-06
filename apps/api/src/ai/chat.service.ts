import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AiProvider, ApiError, ChatCitation, ChatMessage, ChatSession } from '@pm/shared';
import { isStepCount, streamText } from 'ai';

import { UserTimeZoneService } from '../time-zone';
import { aiErrorStatus, describeAiError, isUnreachable } from './ai-errors';
import { AiProviderService } from './ai-provider.service';
import { AI_TOOL_NAMES, AiToolsService } from './ai-tools.service';
import { ChatRepository } from './chat.repository';
import { ChatPromptService } from './chat-prompt.service';

export type ChatStreamEvent =
  | { type: 'question'; data: { message: ChatMessage } }
  | { type: 'citations'; data: { citations: ChatCitation[] } }
  | { type: 'tool'; data: { name: (typeof AI_TOOL_NAMES)[number] } }
  | { type: 'text'; data: { delta: string } }
  | { type: 'error'; data: { message: string } }
  | { type: 'done'; data: { message: ChatMessage; title: string } };

/** A checked, saved user message, ready to be answered. */
export interface ChatTurn {
  userId: string;
  session: ChatSession;
  question: ChatMessage;
}

export const DEFAULT_CHAT_TITLE = 'New chat';
/** Model round trips per reply: a tool call or two, then the answer. */
const MAX_STEPS = 3;
const NO_ANSWER = 'I couldn’t put an answer together. Try asking another way.';

/**
 * One chat reply. `begin` does everything that can fail as a normal HTTP
 * error (AI off, unknown session) and saves the question before any stream
 * starts; `reply` then streams the answer as events. The model only reads:
 * its tools are lookups, and nothing here changes tasks or projects.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly ai: AiProviderService,
    private readonly tools: AiToolsService,
    private readonly prompts: ChatPromptService,
    private readonly repo: ChatRepository,
    private readonly zones: UserTimeZoneService,
  ) {}

  /** 503 when AI is off, 404 for a session that isn't yours. Saves the question. */
  async begin(userId: string, sessionId: string, content: string): Promise<ChatTurn> {
    this.ai.assertEnabled();
    let session = await this.repo.findSession(userId, sessionId);
    if (!session) {
      throw new NotFoundException({
        error: { code: 'NOT_FOUND', message: 'Chat not found' },
      } satisfies ApiError);
    }
    // An untitled chat is named after its first question.
    if (session.messageCount === 0 && session.title === DEFAULT_CHAT_TITLE) {
      const title = titleFrom(content);
      await this.repo.renameSession(session.id, title);
      session = { ...session, title };
    }
    const question = await this.repo.appendMessage({
      sessionId: session.id,
      role: 'user',
      content,
    });
    return { userId, session, question };
  }

  /**
   * Streams the reply, then saves it with its sources. A failure mid-way, or
   * the reader leaving (`signal`), still saves what arrived, marked as
   * interrupted, so the next question has that context.
   */
  async *reply(turn: ChatTurn, signal: AbortSignal): AsyncGenerator<ChatStreamEvent> {
    const { userId, session } = turn;
    yield { type: 'question', data: { message: turn.question } };
    const [saved, timeZone] = await Promise.all([
      this.repo.recentHistory(session.id),
      this.zones.get(userId),
    ]);
    // An interrupted reply can be empty; the model won't take empty turns.
    const history = saved.filter((m) => m.content.trim() !== '');
    const prepared = await this.prompts.prepare(userId, turn.question.content, timeZone);
    yield { type: 'citations', data: { citations: prepared.citations } };

    let text = '';
    let interrupted = false;
    try {
      const result = streamText({
        model: this.ai.model(),
        instructions: prepared.system,
        messages: history,
        tools: this.tools.build(userId),
        stopWhen: isStepCount(MAX_STEPS),
        abortSignal: signal,
        maxRetries: 1,
      });
      for await (const part of result.stream) {
        if (part.type === 'text-delta' && part.text) {
          text += part.text;
          yield { type: 'text', data: { delta: part.text } };
        } else if (part.type === 'tool-call' && isToolName(part.toolName)) {
          yield { type: 'tool', data: { name: part.toolName } };
        } else if (part.type === 'error') {
          throw part.error;
        } else if (part.type === 'abort') {
          interrupted = true;
          break;
        }
      }
    } catch (err) {
      interrupted = true;
      if (!signal.aborted) {
        this.logger.warn(`Chat reply failed: ${describeAiError(err)}`);
        yield { type: 'error', data: { message: friendlyError(err, this.ai.provider()) } };
      }
    }

    const message = await this.repo.appendMessage({
      sessionId: session.id,
      role: 'assistant',
      content: text.trim() || (interrupted ? '' : NO_ANSWER),
      citations: prepared.citations,
      model: this.ai.modelName(),
      interrupted,
    });
    yield { type: 'done', data: { message, title: session.title } };
  }
}

function isToolName(name: string): name is (typeof AI_TOOL_NAMES)[number] {
  return (AI_TOOL_NAMES as readonly string[]).includes(name);
}

/** "How does auth work in the API docs?" as a chat title: one line, at most 60 characters. */
export function titleFrom(content: string): string {
  const line = content.replace(/\s+/g, ' ').trim();
  if (line.length <= 60) return line || DEFAULT_CHAT_TITLE;
  const cut = line.slice(0, 59);
  const space = cut.lastIndexOf(' ');
  return `${(space > 30 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** What the reader sees; details stay in the log. */
export function friendlyError(err: unknown, provider: AiProvider = 'google'): string {
  const status = aiErrorStatus(err);
  if (provider === 'vllm') {
    if (isUnreachable(err)) return 'Couldn’t reach the AI server (VLLM_BASE_URL). Is it running?';
    if (status === 429) return 'The AI server is rate limiting requests. Try again in a minute.';
    if (status === 400 || status === 401 || status === 403 || status === 404) {
      return 'The AI server refused the request. Check VLLM_API_KEY and VLLM_MODEL.';
    }
    return 'The AI couldn’t finish this reply. Try again.';
  }
  if (status === 429) return 'Gemini is rate limiting requests. Try again in a minute.';
  if (status === 400 || status === 401 || status === 403) {
    return 'Gemini refused the request. Check the server’s GEMINI_API_KEY.';
  }
  return 'The AI couldn’t finish this reply. Try again.';
}
