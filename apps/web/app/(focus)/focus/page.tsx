/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Focus (visually hidden; the page shows no title)
 */

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { FocusView } from '@/components/pomodoro/focus-view';

export const metadata: Metadata = { title: 'Focus' };

/**
 * Pomodoro focus mode (docs/design Focus.html). Work and break lengths come
 * from this browser's settings, so everything is rendered on the client.
 * `?taskId=` (a task's "Focus") opens the setup for that task.
 */
export default function FocusPage() {
  return (
    <Suspense>
      <FocusView />
    </Suspense>
  );
}
