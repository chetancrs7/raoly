import type { Metadata } from 'next';

import { ComingSoon, PageHeader } from '@/components/page-header';

export const metadata: Metadata = { title: 'Dashboard' };

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Timer, today, due tasks, calendar and your last 12 months."
      />
      <ComingSoon>The dashboard arrives once projects, tasks and time tracking are in.</ComingSoon>
    </>
  );
}
