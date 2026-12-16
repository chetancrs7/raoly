import type { useRouter } from 'next/navigation';

import type { AppDialog } from './app-dialogs';
import type { ListNav } from './list-nav';

/**
 * Every keyboard shortcut, in one list: the handler, the `?` help dialog and
 * the docs all come from here. docs/features.md → Keyboard shortcuts.
 *
 * `keys` is a combo pressed at once (['shift', 'n']); `sequence` is one key
 * then another within a second (['g', 't']).
 *
 * Scope: 'global' works anywhere in the signed-in app; 'tasks-list' only
 * while the /tasks list view is on screen (not the board).
 */
export type ShortcutScope = 'global' | 'tasks-list';

export type ShortcutGroup = 'Navigation' | 'Panels' | 'Create' | 'Timer' | 'Tasks' | 'General';

export type ShortcutContext = {
  router: ReturnType<typeof useRouter>;
  openDialog: (name: AppDialog) => void;
  /** Whether a timer is running (from the shared current-timer query). */
  timerRunning: () => boolean;
  listNav: ListNav | null;
};

export type Shortcut = {
  id: string;
  label: string;
  group: ShortcutGroup;
  scope: ShortcutScope;
  keys?: string[];
  sequence?: [string, string];
  /** Listed in the help, but handled by its own code (⌘K: the palette's hook). */
  handledElsewhere?: boolean;
  handler?: (ctx: ShortcutContext) => void;
};

export const SHORTCUTS: Shortcut[] = [
  // ── Navigation ────────────────────────────────────────────────────────
  {
    id: 'nav.dashboard',
    label: 'Go to Dashboard',
    group: 'Navigation',
    scope: 'global',
    sequence: ['g', 'd'],
    handler: ({ router }) => {
      router.push('/');
    },
  },
  {
    id: 'nav.tasks',
    label: 'Go to Tasks',
    group: 'Navigation',
    scope: 'global',
    sequence: ['g', 't'],
    handler: ({ router }) => {
      router.push('/tasks');
    },
  },
  {
    id: 'nav.projects',
    label: 'Go to Projects',
    group: 'Navigation',
    scope: 'global',
    sequence: ['g', 'p'],
    handler: ({ router }) => {
      router.push('/projects');
    },
  },
  {
    id: 'nav.calendar',
    label: 'Go to Calendar',
    group: 'Navigation',
    scope: 'global',
    sequence: ['g', 'c'],
    handler: ({ router }) => {
      router.push('/calendar');
    },
  },
  {
    id: 'nav.time',
    label: 'Go to Time tracking',
    group: 'Navigation',
    scope: 'global',
    sequence: ['g', 'm'],
    handler: ({ router }) => {
      router.push('/time');
    },
  },
  {
    id: 'nav.settings',
    label: 'Go to Settings',
    group: 'Navigation',
    scope: 'global',
    sequence: ['g', 's'],
    handler: ({ router }) => {
      router.push('/settings');
    },
  },
  {
    id: 'nav.docs',
    label: 'Search your docs',
    group: 'Navigation',
    scope: 'global',
    keys: ['/'],
    handler: ({ router }) => {
      router.push('/search');
    },
  },

  // ── Panels ────────────────────────────────────────────────────────────
  {
    id: 'panel.palette',
    label: 'Command palette',
    group: 'Panels',
    scope: 'global',
    keys: ['mod', 'k'],
    handledElsewhere: true, // useCommandPaletteHotkey (lib/command-palette.ts)
  },
  {
    id: 'panel.help',
    label: 'Keyboard shortcuts',
    group: 'Panels',
    scope: 'global',
    keys: ['?'],
    handler: ({ openDialog }) => {
      openDialog('help');
    },
  },

  // ── Create ────────────────────────────────────────────────────────────
  {
    id: 'create.task',
    label: 'New task',
    group: 'Create',
    scope: 'global',
    keys: ['n'],
    handler: ({ openDialog }) => {
      openDialog('task');
    },
  },
  {
    id: 'create.project',
    label: 'New project',
    group: 'Create',
    scope: 'global',
    keys: ['shift', 'n'],
    handler: ({ openDialog }) => {
      openDialog('project');
    },
  },

  // ── Timer ─────────────────────────────────────────────────────────────
  {
    id: 'timer.start',
    label: 'Start timer',
    group: 'Timer',
    scope: 'global',
    keys: ['t'],
    // Like the palette: with one already running, go to it instead.
    handler: ({ openDialog, router, timerRunning }) => {
      if (timerRunning()) router.push('/time');
      else openDialog('timer');
    },
  },
  {
    id: 'timer.log',
    label: 'Log time',
    group: 'Timer',
    scope: 'global',
    keys: ['l'],
    handler: ({ openDialog }) => {
      openDialog('time');
    },
  },
  {
    id: 'timer.focus',
    label: 'Focus mode',
    group: 'Timer',
    scope: 'global',
    keys: ['f'],
    handler: ({ router }) => {
      router.push('/focus');
    },
  },

  // ── Task list (/tasks, list view) ─────────────────────────────────────
  {
    id: 'list.next',
    label: 'Next task',
    group: 'Tasks',
    scope: 'tasks-list',
    keys: ['j'],
    handler: ({ listNav }) => listNav?.next(),
  },
  {
    id: 'list.prev',
    label: 'Previous task',
    group: 'Tasks',
    scope: 'tasks-list',
    keys: ['k'],
    handler: ({ listNav }) => listNav?.prev(),
  },
  {
    id: 'list.open',
    label: 'Open task',
    group: 'Tasks',
    scope: 'tasks-list',
    keys: ['enter'],
    handler: ({ listNav }) => listNav?.open(),
  },
  {
    id: 'list.complete',
    label: 'Complete / reopen',
    group: 'Tasks',
    scope: 'tasks-list',
    keys: ['x'],
    handler: ({ listNav }) => listNav?.toggleComplete(),
  },
  {
    id: 'list.edit',
    label: 'Edit task',
    group: 'Tasks',
    scope: 'tasks-list',
    keys: ['e'],
    handler: ({ listNav }) => listNav?.edit(),
  },

  // ── General ───────────────────────────────────────────────────────────
  {
    id: 'general.close',
    label: 'Close dialog / clear selection',
    group: 'General',
    scope: 'global',
    keys: ['escape'],
    // Dialogs close themselves (Radix); on a list, Esc drops the highlight.
    handler: ({ listNav }) => listNav?.clear(),
  },
];

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  'Navigation',
  'Panels',
  'Create',
  'Timer',
  'Tasks',
  'General',
];

export function isMac(): boolean {
  return typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.userAgent);
}

/** One key as shown on a chip: mod → ⌘ / Ctrl, shift → ⇧ / Shift, letters uppercase. */
export function formatKey(key: string, mac: boolean): string {
  switch (key) {
    case 'mod':
      return mac ? '⌘' : 'Ctrl';
    case 'shift':
      return mac ? '⇧' : 'Shift';
    case 'escape':
      return 'Esc';
    case 'enter':
      return '↵';
    default:
      return key.length === 1 ? key.toUpperCase() : key;
  }
}
