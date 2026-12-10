import { Injectable } from '@nestjs/common';
import { aiChatMessages, aiChatSessions, and, asc, db, desc, eq, ilike, sql } from '@pm/db';
import type { ChatCitation, ChatMessage, ChatSession, ChatSessionDetail } from '@pm/shared';

import { escapeLike } from '../common/db/escape-like';

type SessionRow = typeof aiChatSessions.$inferSelect;
type MessageRow = typeof aiChatMessages.$inferSelect;

/** Turns of history sent back to the model with each new message. */
export const HISTORY_TURNS = 20;

/** Chat sessions and messages, always scoped to the user through the session. */
@Injectable()
export class ChatRepository {
  async listSessions(userId: string, limit = 50): Promise<ChatSession[]> {
    const rows = await db
      .select()
      .from(aiChatSessions)
      .where(eq(aiChatSessions.userId, userId))
      .orderBy(desc(aiChatSessions.lastMessageAt), desc(aiChatSessions.createdAt))
      .limit(limit);
    return rows.map(toSession);
  }

  /** Your chats whose title contains `query` (any case), latest conversation first. */
  async searchSessions(userId: string, query: string, limit: number): Promise<ChatSession[]> {
    const rows = await db
      .select()
      .from(aiChatSessions)
      .where(
        and(
          eq(aiChatSessions.userId, userId),
          ilike(aiChatSessions.title, `%${escapeLike(query)}%`),
        ),
      )
      .orderBy(desc(aiChatSessions.lastMessageAt), desc(aiChatSessions.createdAt))
      .limit(limit);
    return rows.map(toSession);
  }

  async createSession(userId: string, title: string): Promise<ChatSession> {
    const row = (await db.insert(aiChatSessions).values({ userId, title }).returning()).at(0);
    if (!row) throw new Error('Chat session insert returned no row');
    return toSession(row);
  }

  async findSession(userId: string, sessionId: string): Promise<ChatSession | null> {
    const row = (
      await db
        .select()
        .from(aiChatSessions)
        .where(and(eq(aiChatSessions.id, sessionId), eq(aiChatSessions.userId, userId)))
        .limit(1)
    ).at(0);
    return row ? toSession(row) : null;
  }

  async findSessionDetail(userId: string, sessionId: string): Promise<ChatSessionDetail | null> {
    const session = await this.findSession(userId, sessionId);
    if (!session) return null;
    const messages = await db
      .select()
      .from(aiChatMessages)
      .where(eq(aiChatMessages.sessionId, sessionId))
      .orderBy(asc(aiChatMessages.createdAt), asc(aiChatMessages.id));
    return { ...session, messages: messages.map(toMessage) };
  }

  async renameSession(sessionId: string, title: string): Promise<void> {
    await db
      .update(aiChatSessions)
      .set({ title, updatedAt: new Date() })
      .where(eq(aiChatSessions.id, sessionId));
  }

  /** Messages go with it (cascade). */
  async deleteSession(userId: string, sessionId: string): Promise<boolean> {
    const rows = await db
      .delete(aiChatSessions)
      .where(and(eq(aiChatSessions.id, sessionId), eq(aiChatSessions.userId, userId)))
      .returning({ id: aiChatSessions.id });
    return rows.length > 0;
  }

  /** Adds a message and bumps the session's count and last-message time. */
  async appendMessage(m: {
    sessionId: string;
    role: 'user' | 'assistant';
    content: string;
    citations?: ChatCitation[];
    model?: string | null;
    interrupted?: boolean;
  }): Promise<ChatMessage> {
    return db.transaction(async (tx) => {
      const row = (
        await tx
          .insert(aiChatMessages)
          .values({
            sessionId: m.sessionId,
            role: m.role,
            content: m.content,
            citations: m.citations ?? [],
            model: m.model ?? null,
            interrupted: m.interrupted ?? false,
          })
          .returning()
      ).at(0);
      if (!row) throw new Error('Chat message insert returned no row');
      await tx
        .update(aiChatSessions)
        .set({
          messageCount: sql`${aiChatSessions.messageCount} + 1`,
          lastMessageAt: row.createdAt,
          updatedAt: new Date(),
        })
        .where(eq(aiChatSessions.id, m.sessionId));
      return toMessage(row);
    });
  }

  /** The last HISTORY_TURNS messages, oldest first, for the model. */
  async recentHistory(
    sessionId: string,
  ): Promise<{ role: 'user' | 'assistant'; content: string }[]> {
    const rows = await db
      .select({ role: aiChatMessages.role, content: aiChatMessages.content })
      .from(aiChatMessages)
      .where(eq(aiChatMessages.sessionId, sessionId))
      .orderBy(desc(aiChatMessages.createdAt), desc(aiChatMessages.id))
      .limit(HISTORY_TURNS);
    return rows.reverse();
  }
}

function toSession(r: SessionRow): ChatSession {
  return {
    id: r.id,
    title: r.title,
    lastMessageAt: r.lastMessageAt.toISOString(),
    messageCount: r.messageCount,
    createdAt: r.createdAt.toISOString(),
  };
}

function toMessage(r: MessageRow): ChatMessage {
  return {
    id: r.id,
    sessionId: r.sessionId,
    role: r.role,
    content: r.content,
    citations: r.citations as ChatCitation[],
    interrupted: r.interrupted,
    createdAt: r.createdAt.toISOString(),
  };
}
