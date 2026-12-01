import type { Metadata } from 'next';

import { ComingSoon, PageHeader } from '@/components/page-header';

export const metadata: Metadata = { title: 'Time tracking' };

export default function TimePage() {
  return (
    <>
      <PageHeader title="Time tracking" description="Start a timer, then review your week." />
      <ComingSoon>The timer and time entries are coming soon.</ComingSoon>
    </>
  );
}
