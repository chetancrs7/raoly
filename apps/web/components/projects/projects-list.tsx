'use client';

import { useListProjects } from '@pm/api-client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, stagger } from 'motion/react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';

import { ProjectCard } from './project-card';
import { ProjectsEmptyState, ProjectsErrorState, ProjectsListSkeleton } from './projects-states';
import type { StatusFilter } from './status-filter';

const PAGE_SIZE = 18; // fills 3 columns evenly

export function ProjectsList({
  status,
  search,
  page,
}: {
  status: StatusFilter;
  search: string;
  page: number;
}) {
  const { data, isPending, isError, error, refetch, isRefetching } = useListProjects({
    status: status === 'all' ? undefined : status,
    search: search || undefined,
    page,
    pageSize: PAGE_SIZE,
  });

  if (isPending) return <ProjectsListSkeleton />;

  if (isError) {
    return (
      <ProjectsErrorState
        error={error}
        retrying={isRefetching}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  if (data.items.length === 0) {
    // Page past the end (e.g. the last item on it was archived): offer page 1.
    if (data.total > 0) return <PastLastPage />;
    return <ProjectsEmptyState hasFilters={Boolean(search) || status !== 'all'} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <motion.ul
        // A new key per filter/page replays the stagger: it signals new data.
        key={`${status}|${search}|${String(page)}`}
        initial="hidden"
        animate="visible"
        variants={{ hidden: {}, visible: { transition: { delayChildren: stagger(0.03) } } }}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {data.items.map((project) => (
          <motion.li
            key={project.id}
            variants={{ hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0 } }}
            transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <ProjectCard project={project} />
          </motion.li>
        ))}
      </motion.ul>
      {data.totalPages > 1 && (
        <Pagination page={data.page} totalPages={data.totalPages} total={data.total} />
      )}
    </div>
  );
}

function usePageHref() {
  const searchParams = useSearchParams();
  return (page: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (page <= 1) params.delete('page');
    else params.set('page', String(page));
    const qs = params.toString();
    return qs ? `/projects?${qs}` : '/projects';
  };
}

function Pagination({
  page,
  totalPages,
  total,
}: {
  page: number;
  totalPages: number;
  total: number;
}) {
  const href = usePageHref();
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-4">
      <p className="text-sm text-ink-muted">
        Page {page} of {totalPages} · {total} projects
      </p>
      <div className="flex gap-2">
        <PageLink href={href(page - 1)} disabled={page <= 1} label="Previous page">
          <ChevronLeft strokeWidth={1.6} aria-hidden />
        </PageLink>
        <PageLink href={href(page + 1)} disabled={page >= totalPages} label="Next page">
          <ChevronRight strokeWidth={1.6} aria-hidden />
        </PageLink>
      </div>
    </nav>
  );
}

function PageLink({
  href,
  disabled,
  label,
  children,
}: {
  href: string;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <Button variant="secondary" size="icon" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button variant="secondary" size="icon" asChild>
      <Link href={href} aria-label={label} scroll={false}>
        {children}
      </Link>
    </Button>
  );
}

function PastLastPage() {
  const href = usePageHref();
  return (
    <div className="rounded-card border border-dashed border-border-strong p-12 text-center">
      <p className="text-sm text-ink-muted">There’s nothing on this page.</p>
      <Button variant="secondary" className="mt-4" asChild>
        <Link href={href(1)}>Go to the first page</Link>
      </Button>
    </div>
  );
}
