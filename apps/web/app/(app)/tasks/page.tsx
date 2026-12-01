import type { Metadata } from 'next';

import { ComingSoon, PageHeader } from '@/components/page-header';

export const metadata: Metadata = { title: 'Tasks' };

export default function TasksPage() {
  return (
    <>
      <PageHeader title="Tasks" description="Every task across all projects." />
      <ComingSoon>The cross-project task list is coming soon.</ComingSoon>
    </>
  );
}
