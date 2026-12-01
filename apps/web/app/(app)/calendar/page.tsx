import type { Metadata } from 'next';

import { ComingSoon, PageHeader } from '@/components/page-header';

export const metadata: Metadata = { title: 'Calendar' };

export default function CalendarPage() {
  return (
    <>
      <PageHeader
        title="Calendar"
        description="Your week: calendar events and time-blocked tasks."
      />
      <ComingSoon>The calendar view is coming soon.</ComingSoon>
    </>
  );
}
