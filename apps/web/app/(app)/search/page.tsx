/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Search your docs
 */

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { PageHeader } from '@/components/page-header';
import { SearchView } from '@/components/search/search-view';

export const metadata: Metadata = { title: 'Search' };

export default function SearchPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader
        title="Search your docs"
        description="Find passages in the Drive files you’ve attached to projects and tasks, by meaning rather than exact words."
      />
      <Suspense>
        <SearchView />
      </Suspense>
    </div>
  );
}
