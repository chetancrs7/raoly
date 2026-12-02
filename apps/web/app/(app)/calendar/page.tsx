import type { Metadata } from 'next';
import { Suspense } from 'react';

import { CalendarPage } from '@/components/calendar/calendar-page';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = { title: 'Calendar' };

/**
 * docs/design Views.html: your Google Calendar, week or month
 * (?view=week|month&date=YYYY-MM-DD). Read-only; events open in Google.
 */
export default function CalendarRoute() {
  return (
    <Suspense fallback={<Skeleton className="h-[560px] w-full rounded-card" />}>
      <CalendarPage />
    </Suspense>
  );
}
