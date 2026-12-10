import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { CommandPalette } from '@/components/command-palette/command-palette';
import { PomodoroWatcher } from '@/components/pomodoro/pomodoro-watcher';
import { ProjectPanel } from '@/components/projects/project-panel';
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
      <main className="flex min-w-0 flex-1 flex-col gap-5 px-8 pt-6 pb-24">{children}</main>
      {/* A running timer stays in view on every page but / and /time. */}
      <RunningTimerPill />
      {/* Ends a pomodoro (and its break) on time, whichever page is open. */}
      <PomodoroWatcher />
      {/* "Still working?" when a timer runs with no activity. */}
      <IdleDetection />
      {/* ⌘K / Ctrl+K, and every "Search ⌘K" button. */}
      <CommandPalette />
    </div>
  );
}
