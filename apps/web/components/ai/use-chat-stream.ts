'use client';

import { getGetChatSessionQueryKey, getListChatSessionsQueryKey } from '@pm/api-client';
import {
  type ChatCitation,
  type ChatMessage,
  zChatStreamCitations,
  zChatStreamDone,
  zChatStreamError,
  zChatStreamQuestion,
  zChatStreamText,
  zChatStreamTool,
} from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getErrorMessage } from '@/lib/api-error';
import { postSse } from '@/lib/sse';

export type ChatTool = 'getOverdueTasks' | 'searchTasks';

/** The turn being answered: shown until the saved messages arrive from the API. */
export interface PendingTurn {
  sessionId: string;
  question: string;
  /** The question's saved id, hidden from the fetched chat while this turn shows. */
  questionId: string | null;
  text: string;
  citations: ChatCitation[];
  tool: ChatTool | null;
  error: string | null;
  /** Set once the server saved the reply. */
  saved: ChatMessage | null;
  streaming: boolean;
}

/**
 * Sends a question and follows the reply stream. One turn at a time; `stop`
 * aborts the request, and the server keeps what had arrived. When the reply
 * is saved, the chat and the chat list are refetched.
 */
export function useChatStream() {
  const qc = useQueryClient();
  const [turn, setTurn] = useState<PendingTurn | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const send = useCallback(
    async (sessionId: string, question: string) => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      const update = (patch: Partial<PendingTurn>) => {
        setTurn((t) => (t && t.sessionId === sessionId ? { ...t, ...patch } : t));
      };
      setTurn({
        sessionId,
        question,
        questionId: null,
        text: '',
        citations: [],
        tool: null,
        error: null,
        saved: null,
        streaming: true,
      });

      let text = '';
      let saved = false;
      try {
        for await (const ev of postSse(
          `/ai/chat/sessions/${sessionId}/messages`,
          { content: question },
          controller.signal,
        )) {
          const data: unknown = JSON.parse(ev.data);
          if (ev.event === 'question') {
            update({ questionId: zChatStreamQuestion.parse(data).message.id });
          } else if (ev.event === 'citations') {
            update({ citations: zChatStreamCitations.parse(data).citations });
          } else if (ev.event === 'tool') {
            update({ tool: zChatStreamTool.parse(data).name });
          } else if (ev.event === 'text') {
            text += zChatStreamText.parse(data).delta;
            update({ text, tool: null });
          } else if (ev.event === 'error') {
            update({ error: zChatStreamError.parse(data).message });
          } else if (ev.event === 'done') {
            saved = true;
            update({ saved: zChatStreamDone.parse(data).message });
          }
        }
      } catch (err) {
        if (!controller.signal.aborted) update({ error: getErrorMessage(err) });
      } finally {
        update({ streaming: false, tool: null });
        if (abort.current === controller) abort.current = null;
        const stopped = controller.signal.aborted && !saved;
        // Stopped: the server saves what had arrived as it notices; give it a
        // moment, then show the saved chat instead of this turn.
        if (stopped) await new Promise((r) => setTimeout(r, 700));
        await Promise.all([
          qc.invalidateQueries({ queryKey: getGetChatSessionQueryKey(sessionId) }),
          qc.invalidateQueries({ queryKey: getListChatSessionsQueryKey() }),
        ]);
        if (stopped) setTurn((t) => (t?.sessionId === sessionId && !t.saved ? null : t));
      }
    },
    [qc],
  );

  const stop = useCallback(() => {
    abort.current?.abort();
  }, []);

  const clear = useCallback(() => {
    setTurn(null);
  }, []);

  return { turn, send, stop, clear };
}
