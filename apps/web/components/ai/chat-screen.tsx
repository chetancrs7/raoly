'use client';

import {
  getListChatSessionsQueryKey,
  useCreateChatSession,
  useDeleteChatSession,
  useGetAiStatus,
  useGetChatSession,
  useListChatSessions,
} from '@pm/api-client';
import { CHAT_MESSAGE_MAX, type ChatSession } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict, parseISO } from 'date-fns';
import { ArrowUp, Loader2, Plus, Sparkles, Square, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage, isNotFound } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { ChatBubble } from './chat-message';
import { type ChatTool, useChatStream } from './use-chat-stream';

const TOOL_LABEL: Record<ChatTool, string> = {
  getOverdueTasks: 'Checking your overdue tasks…',
  searchTasks: 'Searching your tasks…',
};

const SUGGESTIONS = [
  'What’s overdue right now?',
  'Do I have a task about the API docs?',
  'What do my attached files say about authentication?',
];

/** "/chat/<id>" → the id; "/chat" → null. */
function chatIdFrom(pathname: string): string | null {
  return /^\/chat\/([0-9a-f-]{36})$/i.exec(pathname)?.[1] ?? null;
}

/**
 * The /chat screen: your chats on the left, the open one on the right. It
 * lives in the chat layout, so moving between /chat and /chat/<id> keeps a
 * reply streaming (a new chat gets its URL as soon as it exists).
 */
export function ChatScreen() {
  const pathname = usePathname();
  const router = useRouter();
  const routeId = chatIdFrom(pathname);
  // A chat started from /chat, until its URL arrives (navigation can lag the
  // stream, e.g. while a route compiles): its reply must show meanwhile.
  const [createdId, setCreatedId] = useState<string | null>(null);
  useEffect(() => {
    if (routeId) setCreatedId(null);
  }, [routeId]);
  const chatId = routeId ?? createdId;
  const status = useGetAiStatus();
  const stream = useChatStream();
  const create = useCreateChatSession();
  const qc = useQueryClient();
  const enabled = status.data?.enabled === true;

  async function ask(question: string) {
    let id = chatId;
    if (!id) {
      try {
        const session = await create.mutateAsync({ data: {} });
        id = session.id;
        setCreatedId(id);
        router.replace(`/chat/${id}`);
        void qc.invalidateQueries({ queryKey: getListChatSessionsQueryKey() });
      } catch (err) {
        toast.error(getErrorMessage(err));
        return;
      }
    }
    void stream.send(id, question);
  }

  return (
    <div className="flex flex-wrap items-start gap-5">
      <ChatList
        activeId={chatId}
        className="flex-[1_1_240px] lg:max-w-[300px]"
        onDeleted={(id) => {
          if (stream.turn?.sessionId === id) {
            stream.stop();
            stream.clear();
          }
          if (id === chatId) router.push('/chat');
        }}
      />
      <section
        aria-label="Conversation"
        className="flex h-[calc(100vh-11rem)] min-h-[420px] min-w-0 flex-[3_1_480px] flex-col rounded-card border border-border bg-surface"
      >
        {status.data && !enabled && (
          <p className="m-4 mb-0 rounded-[14px] bg-butter-tint px-4 py-3 text-sm text-butter">
            AI is off on this server ({status.data.reason}). Past chats stay readable.
          </p>
        )}
        <Conversation
          key={chatId ?? 'new'}
          chatId={chatId}
          stream={stream}
          onSuggest={(q) => void ask(q)}
          canAsk={enabled}
        />
        <Composer
          disabled={!enabled || create.isPending}
          streaming={stream.turn?.streaming === true}
          onSend={(q) => void ask(q)}
          onStop={stream.stop}
        />
      </section>
    </div>
  );
}

function Conversation({
  chatId,
  stream,
  onSuggest,
  canAsk,
}: {
  chatId: string | null;
  stream: ReturnType<typeof useChatStream>;
  onSuggest: (q: string) => void;
  canAsk: boolean;
}) {
  const detail = useGetChatSession(chatId ?? '', { query: { enabled: chatId !== null } });
  const scroller = useRef<HTMLDivElement>(null);
  const fetched = detail.data?.messages ?? [];
  const turn = stream.turn?.sessionId === chatId ? stream.turn : null;
  // The pending turn shows until the refetched chat contains its saved reply;
  // meanwhile its question is drawn from the turn, not the fetched list.
  const pending =
    turn && !(turn.saved && fetched.some((m) => m.id === turn.saved?.id)) ? turn : null;
  const messages = pending ? fetched.filter((m) => m.id !== pending.questionId) : fetched;

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages.length, pending?.text, pending?.tool, pending?.error]);

  if (chatId && detail.isError && isNotFound(detail.error)) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="font-display text-xl">Chat not found</p>
        <p className="text-sm text-ink-muted">It was deleted, or it belongs to another account.</p>
        <Button variant="secondary" asChild>
          <Link href="/chat">New chat</Link>
        </Button>
      </div>
    );
  }

  const empty = !chatId || (detail.data && messages.length === 0 && !pending);
  return (
    <div
      ref={scroller}
      role="log"
      aria-live="polite"
      aria-busy={pending?.streaming}
      className="flex flex-1 flex-col gap-6 overflow-y-auto px-5 py-6 sm:px-7"
    >
      {chatId && detail.isPending && (
        <div className="flex flex-col gap-4">
          <Skeleton className="ml-auto h-10 w-2/3 rounded-[18px]" />
          <Skeleton className="h-24 w-5/6 rounded-[18px]" />
        </div>
      )}
      {empty && !pending && (
        <div className="m-auto flex max-w-md flex-col items-center gap-4 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-lilac-tint text-lilac">
            <Sparkles className="size-5" strokeWidth={1.6} aria-hidden />
          </span>
          <div>
            <p className="font-display text-xl">Ask about your work</p>
            <p className="mt-1 text-sm text-ink-muted">
              Answers draw on the Drive files you attached, with numbered sources, and can look up
              your tasks. It only reads; nothing is changed.
            </p>
          </div>
          {canAsk && (
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <Button
                  key={s}
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onSuggest(s);
                  }}
                >
                  {s}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
      {messages.map((m) => (
        <ChatBubble
          key={m.id}
          role={m.role}
          content={m.content}
          citations={m.citations}
          interrupted={m.interrupted}
        />
      ))}
      {pending && (
        <>
          <ChatBubble role="user" content={pending.question} />
          <ChatBubble role="assistant" content={pending.text} citations={pending.citations}>
            {pending.streaming && !pending.text && (
              <p className="flex items-center gap-2 text-sm text-ink-muted">
                <Loader2 className="size-4 animate-spin" strokeWidth={1.6} aria-hidden />
                {pending.tool ? TOOL_LABEL[pending.tool] : 'Thinking…'}
              </p>
            )}
            {pending.streaming && pending.text && pending.tool && (
              <p className="text-sm text-ink-muted">{TOOL_LABEL[pending.tool]}</p>
            )}
            {pending.error && <p className="text-sm text-coral">{pending.error}</p>}
          </ChatBubble>
        </>
      )}
    </div>
  );
}

function Composer({
  disabled,
  streaming,
  onSend,
  onStop,
}: {
  disabled: boolean;
  streaming: boolean;
  onSend: (q: string) => void;
  onStop: () => void;
}) {
  const [value, setValue] = useState('');
  const text = value.trim();

  function submit() {
    if (!text || disabled || streaming) return;
    onSend(text);
    setValue('');
  }
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="m-3 mt-0 flex items-end gap-2 rounded-[18px] border border-border-strong bg-canvas p-2 focus-within:border-ring"
    >
      <label htmlFor="chat-input" className="sr-only">
        Your question
      </label>
      <textarea
        id="chat-input"
        value={value}
        rows={1}
        maxLength={CHAT_MESSAGE_MAX}
        disabled={disabled}
        placeholder={disabled ? 'AI is off' : 'Ask about your docs, tasks or projects…'}
        onChange={(e) => {
          setValue(e.target.value);
        }}
        onKeyDown={onKeyDown}
        className="field-sizing-content max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2 text-[15px] outline-none placeholder:text-ink-muted disabled:cursor-not-allowed"
      />
      {streaming ? (
        <Button type="button" size="icon-sm" variant="secondary" aria-label="Stop" onClick={onStop}>
          <Square className="size-3.5 fill-current" strokeWidth={1.6} aria-hidden />
        </Button>
      ) : (
        <Button type="submit" size="icon-sm" aria-label="Send" disabled={disabled || !text}>
          <ArrowUp strokeWidth={1.8} aria-hidden />
        </Button>
      )}
    </form>
  );
}

function ChatList({
  activeId,
  className,
  onDeleted,
}: {
  activeId: string | null;
  className?: string;
  onDeleted: (id: string) => void;
}) {
  const list = useListChatSessions();
  const [deleting, setDeleting] = useState<ChatSession | null>(null);
  const items = list.data?.items ?? [];

  return (
    <nav
      aria-label="Your chats"
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-3',
        className,
      )}
    >
      <Button variant="secondary" asChild className="justify-start">
        <Link href="/chat">
          <Plus strokeWidth={1.8} aria-hidden /> New chat
        </Link>
      </Button>
      {list.isPending && <Skeleton className="h-24 w-full rounded-[12px]" />}
      {list.isError && <p className="px-2 text-sm text-coral">Couldn’t load your chats.</p>}
      {list.data && items.length === 0 && (
        <p className="px-2 py-1 text-sm text-ink-faint">No chats yet.</p>
      )}
      {items.length > 0 && (
        <ul className="-mx-1 flex max-h-[calc(100vh-17rem)] flex-col gap-0.5 overflow-y-auto px-1">
          {items.map((s) => (
            <li key={s.id} className="group relative">
              <Link
                href={`/chat/${s.id}`}
                aria-current={s.id === activeId ? 'page' : undefined}
                className={cn(
                  'flex flex-col rounded-[12px] px-3 py-2 pr-10 transition-colors duration-160',
                  s.id === activeId ? 'bg-raised text-ink' : 'text-ink-soft hover:bg-raised/60',
                )}
              >
                <span className="truncate text-sm">{s.title}</span>
                <span className="text-xs text-ink-faint">
                  {formatDistanceToNowStrict(parseISO(s.lastMessageAt), { addSuffix: true })}
                </span>
              </Link>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${s.title}`}
                className="absolute top-1/2 right-1 size-8 -translate-y-1/2 opacity-100 hover:text-coral sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
                onClick={() => {
                  setDeleting(s);
                }}
              >
                <Trash2 className="size-4" strokeWidth={1.6} aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <DeleteChatDialog
          session={deleting}
          onClose={() => {
            setDeleting(null);
          }}
          onDeleted={onDeleted}
        />
      )}
    </nav>
  );
}

function DeleteChatDialog({
  session,
  onClose,
  onDeleted,
}: {
  session: ChatSession;
  onClose: () => void;
  onDeleted: (id: string) => void;
}) {
  const del = useDeleteChatSession();
  const qc = useQueryClient();

  async function confirm() {
    try {
      await del.mutateAsync({ id: session.id });
      toast.success('Chat deleted', { description: session.title });
      onDeleted(session.id);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      await qc.invalidateQueries({ queryKey: getListChatSessionsQueryKey() });
    }
  }

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this chat?</AlertDialogTitle>
          <AlertDialogDescription>
            “{session.title}” and its {session.messageCount}{' '}
            {session.messageCount === 1 ? 'message' : 'messages'} are deleted permanently.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost">Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={del.isPending}
            onClick={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            {del.isPending ? 'Deleting…' : 'Delete chat'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
