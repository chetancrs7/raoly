import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { PomodoroWatcher } from '@/components/pomodoro/pomodoro-watcher';
import { IdleDetection } from '@/components/timer/idle-detection';
import { getServerSession } from '@/lib/session';

/**
 * Full-screen, signed-in pages without the rail (docs/design Focus.html:
 * "/focus, full screen, no navigation"). Same server-side session check as
 * the (app) shell.
 */
export default async function FocusLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  if (!session) redirect('/login');

  return (
    <>
      {children}
      <PomodoroWatcher />
      <IdleDetection />
    </>
  );
}
