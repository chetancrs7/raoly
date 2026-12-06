import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  type ApiError,
  type ChatSession,
  type ChatSessionDetail,
  type ChatSessionList,
  type CreateChatSessionInput,
  type SendChatMessageInput,
  zChatSession,
  zChatSessionDetail,
  zChatSessionList,
  zCreateChatSessionInput,
  zId,
  zSendChatMessageInput,
} from '@pm/shared';
import type { Request, Response } from 'express';

import { CurrentUser } from '../auth';
import { zodBody, zodParam } from '../common/pipes/zod-validation.pipe';
import { ApiErrorResponses, ApiUuidParam, ApiZodBody, ApiZodResponse } from '../common/swagger';
import { ChatRepository } from './chat.repository';
import { ChatService, type ChatStreamEvent, DEFAULT_CHAT_TITLE } from './chat.service';

const notFound = () =>
  new NotFoundException({
    error: { code: 'NOT_FOUND', message: 'Chat not found' },
  } satisfies ApiError);

/**
 * AI chat over your attached files, with read-only task lookups. Sessions are
 * plain JSON; sending a message answers as a server-sent event stream.
 */
@ApiTags('ai')
@ApiErrorResponses(401)
@Controller('ai/chat')
export class ChatController {
  private readonly logger = new Logger(ChatController.name);

  constructor(
    private readonly chat: ChatService,
    private readonly repo: ChatRepository,
  ) {}

  @Get('sessions')
  @ApiOperation({ operationId: 'listChatSessions', summary: 'Your chats, most recent first' })
  @ApiZodResponse({ status: 200, description: 'Chats', schema: zChatSessionList })
  async listSessions(@CurrentUser('id') userId: string): Promise<ChatSessionList> {
    return { items: await this.repo.listSessions(userId) };
  }

  @Post('sessions')
  @HttpCode(201)
  @ApiOperation({ operationId: 'createChatSession', summary: 'Start a chat' })
  @ApiZodBody(zCreateChatSessionInput)
  @ApiZodResponse({ status: 201, description: 'The new chat', schema: zChatSession })
  @ApiErrorResponses(400)
  createSession(
    @CurrentUser('id') userId: string,
    @Body(zodBody(zCreateChatSessionInput)) input: CreateChatSessionInput,
  ): Promise<ChatSession> {
    return this.repo.createSession(userId, input.title ?? DEFAULT_CHAT_TITLE);
  }

  @Get('sessions/:id')
  @ApiOperation({ operationId: 'getChatSession', summary: 'A chat with its messages' })
  @ApiUuidParam()
  @ApiZodResponse({ status: 200, description: 'The chat', schema: zChatSessionDetail })
  @ApiErrorResponses(400, 404)
  async getSession(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<ChatSessionDetail> {
    const session = await this.repo.findSessionDetail(userId, id);
    if (!session) throw notFound();
    return session;
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteChatSession', summary: 'Delete a chat and its messages' })
  @ApiUuidParam()
  @ApiZodResponse({ status: 204, description: 'Deleted' })
  @ApiErrorResponses(400, 404)
  async deleteSession(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
  ): Promise<void> {
    if (!(await this.repo.deleteSession(userId, id))) throw notFound();
  }

  /**
   * Answers as `text/event-stream`: `citations`, then `tool` / `text` events,
   * `error` on failure, `done` with the saved reply. Everything that can fail
   * up front (validation, AI off, unknown chat) is a normal JSON error before
   * the stream starts; after that, errors arrive as `error` events. Closing
   * the connection stops generation and keeps what arrived.
   */
  @Post('sessions/:id/messages')
  @ApiOperation({
    operationId: 'sendChatMessage',
    summary: 'Ask a question; the reply streams back as server-sent events',
  })
  @ApiUuidParam()
  @ApiZodBody(zSendChatMessageInput)
  @ApiProduces('text/event-stream')
  @ApiErrorResponses(400, 404, 503)
  async sendMessage(
    @CurrentUser('id') userId: string,
    @Param('id', zodParam(zId)) id: string,
    @Body(zodBody(zSendChatMessageInput)) input: SendChatMessageInput,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    // Throws (→ JSON error via the exception filter) before any stream bytes.
    const turn = await this.chat.begin(userId, id, input.content);

    const stop = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) stop.abort();
    });
    req.socket.setTimeout(0);
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // proxies (nginx, tunnels) must not buffer
    res.flushHeaders();

    const send = (event: ChatStreamEvent) => {
      if (!res.writableEnded)
        res.write(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);
    };
    try {
      for await (const event of this.chat.reply(turn, stop.signal)) send(event);
    } catch (err) {
      // Exception filters can't answer once the stream has started.
      this.logger.error(`Chat stream failed: ${err instanceof Error ? err.message : String(err)}`);
      send({
        type: 'error',
        data: { message: 'Something went wrong while answering. Try again.' },
      });
    } finally {
      res.end();
    }
  }
}
