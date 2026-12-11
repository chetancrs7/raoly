/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   (project panel: h2 Projects, in its own <aside>)
 *   h1 Projects
 *     h2 one per project card
 */

import type { Metadata } from 'next';

import { PageHeader } from '@/components/page-header';
import { CreateProjectDialog } from '@/components/projects/create-project-dialog';
import { ProjectsFilters } from '@/components/projects/projects-filters';
import { ProjectsList } from '@/components/projects/projects-list';
import { parseStatusFilter } from '@/components/projects/status-filter';

export const metadata: Metadata = { title: 'Projects' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Filters live in the URL: ?status=active|completed|archived&search=…&page=2 */
export default async function ProjectsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const status = parseStatusFilter(first(params.status));
  const search = first(params.search)?.trim().slice(0, 100) ?? '';
  const pageNumber = Number(first(params.page));
  const page = Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader title="Projects" description="Every project, in one place." />
        <CreateProjectDialog />
      </div>
      <ProjectsFilters />
      <ProjectsList status={status} search={search} page={page} />
    </>
  );
}
