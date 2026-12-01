import type { Metadata } from 'next';

import { ComingSoon, PageHeader } from '@/components/page-header';

export const metadata: Metadata = { title: 'Projects' };

export default function ProjectsPage() {
  return (
    <>
      <PageHeader
        title="Projects"
        description="Every project, with its tasks, time, GitHub, files and health."
      />
      <ComingSoon>The project list is coming in the next branch.</ComingSoon>
    </>
  );
}
