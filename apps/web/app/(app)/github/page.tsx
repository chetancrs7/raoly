import type { Metadata } from 'next';

import { ComingSoon, PageHeader } from '@/components/page-header';

export const metadata: Metadata = { title: 'GitHub' };

export default function GitHubPage() {
  return (
    <>
      <PageHeader title="GitHub" description="Linked repositories and activity across projects." />
      <ComingSoon>The GitHub view is coming soon.</ComingSoon>
    </>
  );
}
