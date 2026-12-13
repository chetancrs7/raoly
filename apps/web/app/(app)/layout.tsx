import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { MainContent } from '@/components/a11y/main-content';
import { AppDialogs } from '@/components/app-dialogs/app-dialogs';
import { CommandPaletteLoader } from '@/components/command-palette/command-palette-loader';
import { KeyboardShortcuts } from '@/components/keyboard/keyboard-shortcuts';
import { PageTransition } from '@/components/motion/page-transition';
import { PomodoroWatcher } from '@/components/pomodoro/pomodoro-watcher';
import { ProjectPanel } from '@/components/projects/project-panel';
import { OfflineBanner } from '@/components/pwa/offline-banner';
import { Sidebar } from '@/components/sidebar';
import { IdleDetection } from '@/components/timer/idle-detection';
import { RunningTimerPill } from '@/components/timer/running-timer-pill';
import { getServerSession } from '@/lib/session';

/**
 * The signed-in shell: icon rail, the project panel on project pages, then
 * the page. Every route in (app) requires a session. The redirect happens on
 * the server, so signed-out browsers never receive the shell's HTML. (This
 * is UX; the API enforces auth itself.)
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  if (!session) redirect('/login');

  const { name, email } = session.user;

  return (
    <div className="flex min-h-screen gap-3">
      {/* The rail stays put while the page scrolls. Below 640px the design
          swaps it for bottom tabs, which land with the mobile branch. */}
      <div className="sticky top-0 hidden h-screen shrink-0 py-4 pl-4 sm:block">
        <Sidebar user={{ name, email }} />
      </div>
      {/* Only on /projects/* and /github (renders nothing elsewhere). */}
      <ProjectPanel />
      {/* #main-content: the skip link's target; focused after each navigation. */}
      <MainContent className="min-w-0 flex-1 px-8 pt-6 pb-24 outline-none">
        {/* Only the page re-enters on navigation; the chrome around it stays. */}
        {/* Above the page, so it stays put while pages change under it. */}
        <OfflineBanner />
        <PageTransition className="flex flex-col gap-5">{children}</PageTransition>
      </MainContent>
      {/* A running timer stays in view on every page but / and /time. */}
      <RunningTimerPill />
      {/* Ends a pomodoro (and its break) on time, whichever page is open. */}
      <PomodoroWatcher />
      {/* "Still working?" when a timer runs with no activity. */}
      <IdleDetection />
      {/* ⌘K / Ctrl+K, and every "Search ⌘K" button. The palette loads on its first open. */}
      <CommandPaletteLoader />
      {/* New task, log time, start timer, new project: from the palette or N, L, T, ⇧N. */}
      <AppDialogs />
      {/* N, L, T, G then T, ? and the rest (lib/keyboard/shortcuts.ts). */}
      <KeyboardShortcuts />
    </div>
  );
}
