'use client';

import { type SearchResponse, useGetCurrentTimer, useGetSearch } from '@pm/api-client';
import { formatDistanceToNowStrict } from 'date-fns';
import {
  Calendar,
  Circle,
  CircleCheck,
  Clock,
  CodeXml,
  FileText,
  Folder,
  FolderPlus,
  Keyboard,
  LayoutDashboard,
  ListChecks,
  Loader2,
  type LucideIcon,
  MessageCircle,
  MessageSquarePlus,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Target,
  Timer,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { CreateProjectDialog } from '@/components/projects/create-project-dialog';
import { TaskDialog } from '@/components/tasks/task-dialog';
import { TimeEntryDialog } from '@/components/time/time-entry-dialog';
import { TimerStartDialog } from '@/components/timer/timer-start-dialog';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandIcon,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
  Kbd,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  setCommandPaletteOpen,
  takeReturnFocus,
  useCommandPaletteHotkey,
  useCommandPaletteOpen,
  useModKey,
} from '@/lib/command-palette';
import {
  type AppDialog,
  closeAppDialog,
  openAppDialog,
  useAppDialog,
} from '@/lib/keyboard/app-dialogs';
import { pushRecent, readRecent, type RecentItem, type RecentKind } from '@/lib/recent-items';

/** Results per group; the palette is for jumping, the full pages are for browsing. */
const PER_GROUP = 5;
const MIN_QUERY = 2;
const DEBOUNCE_MS = 200;

interface GoTo {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Other words it answers to. */
  keywords?: string;
}

// The rail's destinations, in its order, plus Focus.
const GO_TO: GoTo[] = [
  { label: 'Dashboard', href: '/', icon: LayoutDashboard, keywords: 'home' },
  { label: 'Projects', href: '/projects', icon: Folder },
  { label: 'Tasks', href: '/tasks', icon: ListChecks, keywords: 'todo' },
  { label: 'Time tracking', href: '/time', icon: Clock, keywords: 'entries timesheet' },
  { label: 'Calendar', href: '/calendar', icon: Calendar, keywords: 'week events' },
  { label: 'Search your docs', href: '/search', icon: Search, keywords: 'drive documents' },
  { label: 'AI chat', href: '/chat', icon: MessageCircle, keywords: 'assistant' },
  { label: 'GitHub', href: '/github', icon: CodeXml, keywords: 'commits pull requests' },
  { label: 'Focus', href: '/focus', icon: Target, keywords: 'pomodoro' },
  { label: 'Settings', href: '/settings', icon: SlidersHorizontal, keywords: 'integrations' },
];

const RECENT_ICON: Record<RecentKind, LucideIcon> = {
  task: ListChecks,
  project: Folder,
  chat: MessageCircle,
};

const matches = (q: string, ...texts: (string | undefined)[]) =>
  !q || texts.some((t) => t?.toLowerCase().includes(q));

/**
 * The ⌘K palette (Palette.html), mounted once in the signed-in shell.
 * Actions and Go to filter as you type; from 2 characters, one request
 * searches tasks, projects, attached documents and AI chats. With nothing
 * typed it also lists what you last opened from it on this device.
 *
 * Actions that open a dialog close the palette first: two Radix dialogs
 * open at once fight over focus and Esc.
 */
export function CommandPalette() {
  const open = useCommandPaletteOpen();
  const router = useRouter();
  const mod = useModKey();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [recent, setRecent] = useState<RecentItem[]>([]);
  // Shared with the keyboard shortcuts (N, L, T, ⇧N, ?): one of each dialog.
  const dialog = useAppDialog();

  useCommandPaletteHotkey();

  useEffect(() => {
    if (open) {
      setRecent(readRecent());
    } else {
      setQuery('');
      setDebounced('');
    }
  }, [open]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(query.trim());
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(t);
    };
  }, [query]);

  const searching = open && debounced.length >= MIN_QUERY;
  const search = useGetSearch(
    { q: debounced, limit: PER_GROUP },
    { query: { enabled: searching, staleTime: 30_000, placeholderData: (prev) => prev } },
  );
  // Shared with the running-timer pill (same query key).
  const timer = useGetCurrentTimer({ query: { enabled: open } });
  const running = timer.data?.running === true;

  const q = query.trim().toLowerCase();
  // Results for an older query stay up while the next one loads, but never
  // for a query that's now too short.
  const results: SearchResponse | undefined =
    query.trim().length >= MIN_QUERY ? search.data : undefined;
  const pending =
    query.trim().length >= MIN_QUERY && (query.trim() !== debounced || search.isFetching);

  function close() {
    setCommandPaletteOpen(false);
  }
  function go(href: string) {
    close();
    router.push(href);
  }
  function openItem(item: Omit<RecentItem, 'at'>) {
    setRecent(pushRecent(item));
    go(item.href);
  }
  function openDialog(name: AppDialog) {
    close();
    // After the palette's own close (and its focus restore) has run.
    setTimeout(() => {
      openAppDialog(name);
    }, 0);
  }

  const actions = [
    running
      ? {
          id: 'timer',
          label: 'Go to the running timer',
          icon: Timer,
          run: () => {
            go('/time');
          },
        }
      : {
          id: 'timer',
          label: 'Start timer',
          icon: Play,
          run: () => {
            openDialog('timer');
          },
        },
    {
      id: 'task',
      label: 'New task',
      icon: Plus,
      run: () => {
        openDialog('task');
      },
    },
    {
      id: 'time',
      label: 'Log time',
      icon: Clock,
      run: () => {
        openDialog('time');
      },
    },
    {
      id: 'project',
      label: 'New project',
      icon: FolderPlus,
      run: () => {
        openDialog('project');
      },
    },
    {
      id: 'focus',
      label: 'Start a focus session',
      icon: Target,
      keywords: 'pomodoro',
      run: () => {
        go('/focus');
      },
    },
    {
      id: 'shortcuts',
      label: 'Keyboard shortcuts',
      icon: Keyboard,
      keywords: 'keys hotkeys help ?',
      run: () => {
        openDialog('help');
      },
    },
    {
      id: 'chat',
      label: 'New AI chat',
      icon: MessageSquarePlus,
      run: () => {
        go('/chat');
      },
    },
  ].filter((a) => matches(q, a.label, a.keywords));
  const goTo = GO_TO.filter((g) => matches(q, g.label, g.keywords, g.href));
  const showRecent = !q && recent.length > 0;

  const tasks = results?.tasks ?? [];
  const projects = results?.projects ?? [];
  const documents = results?.documents ?? [];
  const chats = results?.chatSessions ?? [];
  const found = tasks.length + projects.length + documents.length + chats.length > 0;
  const typed = query.trim();

  return (
    <>
      <Dialog open={open} onOpenChange={setCommandPaletteOpen}>
        <DialogContent
          showCloseButton={false}
          onCloseAutoFocus={(e) => {
            const el = takeReturnFocus();
            if (el && el !== document.body) {
              e.preventDefault();
              el.focus();
            }
          }}
          className="top-4 max-w-[calc(100%-2rem)] translate-y-0 gap-0 overflow-hidden rounded-card border-border-strong p-0 shadow-[0_30px_80px_rgba(0,0,0,.6)] sm:top-24 sm:max-w-[680px]"
        >
          <DialogTitle className="sr-only">Command palette</DialogTitle>
          <DialogDescription className="sr-only">
            Run an action, go to a page, or search your tasks, projects, documents and chats.
          </DialogDescription>
          <Command shouldFilter={false} loop label="Command palette">
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder="Type a command, project or task…"
              icon={
                pending ? (
                  <Loader2
                    className="size-5 shrink-0 animate-spin text-ink-muted"
                    strokeWidth={1.6}
                    aria-hidden
                  />
                ) : undefined
              }
            >
              <Kbd className="hidden sm:inline-flex">Esc</Kbd>
            </CommandInput>
            <CommandList>
              <CommandEmpty>
                {pending ? (
                  'Searching…'
                ) : (
                  <>
                    Nothing matches “{typed}”.
                    <span className="mt-1 block text-xs text-ink-faint">
                      Try fewer letters, or press <Kbd>Esc</Kbd> to close.
                    </span>
                  </>
                )}
              </CommandEmpty>

              {actions.length > 0 && (
                <CommandGroup heading="Actions">
                  {actions.map((a) => (
                    <CommandItem key={a.id} value={`action:${a.id}`} onSelect={a.run}>
                      <CommandIcon>
                        <a.icon strokeWidth={1.6} />
                      </CommandIcon>
                      <span className="min-w-0 flex-1 truncate">{a.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {goTo.length > 0 && (
                <CommandGroup heading="Go to">
                  {goTo.map((g) => (
                    <CommandItem
                      key={g.href}
                      value={`goto:${g.href}`}
                      onSelect={() => {
                        go(g.href);
                      }}
                    >
                      <CommandIcon>
                        <g.icon strokeWidth={1.6} />
                      </CommandIcon>
                      <span className="min-w-0 flex-1 truncate">{g.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {showRecent && (
                <CommandGroup heading="Recent">
                  {recent.map((r) => {
                    const Icon = RECENT_ICON[r.kind];
                    return (
                      <CommandItem
                        key={`${r.kind}:${r.id}`}
                        value={`recent:${r.kind}:${r.id}`}
                        onSelect={() => {
                          openItem(r);
                        }}
                      >
                        <CommandIcon>
                          <Icon strokeWidth={1.6} />
                        </CommandIcon>
                        <span className="min-w-0 flex-1 truncate">{r.label}</span>
                        <CommandShortcut>
                          {formatDistanceToNowStrict(r.at, { addSuffix: true })}
                        </CommandShortcut>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}

              {tasks.length > 0 && (
                <CommandGroup heading="Tasks">
                  {tasks.map((t) => {
                    const done = t.status === 'done' || t.status === 'cancelled';
                    return (
                      <CommandItem
                        key={t.id}
                        value={`task:${t.id}`}
                        onSelect={() => {
                          openItem({
                            kind: 'task',
                            id: t.id,
                            label: t.title,
                            href: `/tasks/${t.id}`,
                          });
                        }}
                      >
                        <CommandIcon className={done ? 'text-mint' : undefined}>
                          {done ? <CircleCheck strokeWidth={1.6} /> : <Circle strokeWidth={1.6} />}
                        </CommandIcon>
                        <span
                          className={
                            done
                              ? 'min-w-0 flex-1 truncate text-ink-muted line-through'
                              : 'min-w-0 flex-1 truncate'
                          }
                        >
                          {t.title}
                        </span>
                        <CommandShortcut>{t.projectName}</CommandShortcut>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}

              {projects.length > 0 && (
                <CommandGroup heading="Projects">
                  {projects.map((p) => (
                    <CommandItem
                      key={p.id}
                      value={`project:${p.id}`}
                      onSelect={() => {
                        openItem({
                          kind: 'project',
                          id: p.id,
                          label: p.name,
                          href: `/projects/${p.id}`,
                        });
                      }}
                    >
                      <CommandIcon>
                        <span
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: p.color ?? 'var(--color-ink-faint)' }}
                        />
                      </CommandIcon>
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      {p.status !== 'active' && (
                        <CommandShortcut className="capitalize">{p.status}</CommandShortcut>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {documents.length > 0 && (
                <CommandGroup heading="Documents">
                  {documents.map((d) => (
                    <CommandItem
                      key={d.chunkId}
                      value={`document:${d.chunkId}`}
                      onSelect={() => {
                        close();
                        window.open(
                          d.webViewLink ?? `https://drive.google.com/file/d/${d.driveFileId}/view`,
                          '_blank',
                          'noopener,noreferrer',
                        );
                      }}
                    >
                      <CommandIcon>
                        <FileText strokeWidth={1.6} />
                      </CommandIcon>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate">{d.fileName}</span>
                        <span className="truncate text-xs text-ink-faint">{d.snippet}</span>
                      </span>
                      <CommandShortcut>Drive ↗</CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {chats.length > 0 && (
                <CommandGroup heading="AI chats">
                  {chats.map((c) => (
                    <CommandItem
                      key={c.id}
                      value={`chat:${c.id}`}
                      onSelect={() => {
                        openItem({ kind: 'chat', id: c.id, label: c.title, href: `/chat/${c.id}` });
                      }}
                    >
                      <CommandIcon>
                        <MessageCircle strokeWidth={1.6} />
                      </CommandIcon>
                      <span className="min-w-0 flex-1 truncate">{c.title}</span>
                      <CommandShortcut>
                        {formatDistanceToNowStrict(new Date(c.lastMessageAt), { addSuffix: true })}
                      </CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {/* Past the first five: the full pages, with the query filled in. */}
              {results && typed.length >= MIN_QUERY && (
                <>
                  {found ? (
                    <CommandSeparator />
                  ) : (
                    !pending && (
                      <p role="status" className="px-3 pt-2.5 pb-1.5 text-sm text-ink-muted">
                        No tasks, projects, documents or chats match “{typed}”.
                      </p>
                    )
                  )}
                  <CommandGroup heading="Search everything">
                    <CommandItem
                      value="more:tasks"
                      onSelect={() => {
                        go(`/tasks?search=${encodeURIComponent(typed)}`);
                      }}
                    >
                      <CommandIcon>
                        <ListChecks strokeWidth={1.6} />
                      </CommandIcon>
                      <span className="min-w-0 flex-1 truncate">All tasks matching “{typed}”</span>
                    </CommandItem>
                    <CommandItem
                      value="more:docs"
                      onSelect={() => {
                        go(`/search?q=${encodeURIComponent(typed)}`);
                      }}
                    >
                      <CommandIcon>
                        <Search strokeWidth={1.6} />
                      </CommandIcon>
                      <span className="min-w-0 flex-1 truncate">
                        Search your docs for “{typed}”
                      </span>
                    </CommandItem>
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
          <div className="hidden flex-wrap items-center gap-4 border-t border-border px-5 py-3 text-xs text-ink-faint sm:flex">
            <span className="inline-flex items-center gap-1">
              <Kbd>↑</Kbd> <Kbd>↓</Kbd> move
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>↵</Kbd> run
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>{mod}</Kbd> <Kbd>K</Kbd> toggle
            </span>
          </div>
        </DialogContent>
      </Dialog>

      <TaskDialog
        open={dialog === 'task'}
        onOpenChange={(o) => {
          if (!o) closeAppDialog('task');
        }}
      />
      <TimeEntryDialog
        open={dialog === 'time'}
        onOpenChange={(o) => {
          if (!o) closeAppDialog('time');
        }}
      />
      <TimerStartDialog
        open={dialog === 'timer'}
        onOpenChange={(o) => {
          if (!o) closeAppDialog('timer');
        }}
      />
      <CreateProjectDialog
        open={dialog === 'project'}
        onOpenChange={(o) => {
          if (!o) closeAppDialog('project');
        }}
      />
    </>
  );
}
