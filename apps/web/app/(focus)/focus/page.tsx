import type { Metadata } from 'next';

import { FocusView } from '@/components/pomodoro/focus-view';

export const metadata: Metadata = { title: 'Focus' };

/**
 * Pomodoro focus mode (docs/design Focus.html). Work and break lengths come
 * from this browser's settings, so everything is rendered on the client.
 */
export default function FocusPage() {
  return <FocusView />;
}
