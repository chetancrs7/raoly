'use client';

import { AlertCircle, FolderPlus, SearchX } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';

import { CreateProjectDialog } from './create-project-dialog';

/**
 * Two different empties: a filter that matches nothing (offer to clear it)
 * and no projects at all (offer to create the first one).
 */
export function ProjectsEmptyState({ hasFilters }: { hasFilters: boolean }) {
  if (hasFilters) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border-strong p-12 text-center">
        <SearchX className="size-8 text-ink-faint" strokeWidth={1.6} aria-hidden />
        <p className="text-sm text-ink-muted">No projects match your filters.</p>
        <Button variant="secondary" asChild>
          <Link href="/projects" scroll={false}>
            Clear filters
          </Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border-strong p-12 text-center">
      <FolderPlus className="size-10 text-ink-faint" strokeWidth={1.4} aria-hidden />
      <h2 className="font-display text-xl font-medium">No projects yet</h2>
      <p className="max-w-sm text-sm text-ink-muted">
        Create your first project to start tracking tasks and time.
      </p>
      <div className="mt-2">
        <CreateProjectDialog />
      </div>
    </div>
  );
}

export function ProjectsErrorState({
  error,
  onRetry,
  retrying = false,
  title = 'Couldn’t load projects',
}: {
  error: unknown;
  onRetry: () => void;
  retrying?: boolean;
  title?: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-card border border-coral/30 bg-coral-tint/40 p-10 text-center"
    >
      <AlertCircle className="size-8 text-coral" strokeWidth={1.6} aria-hidden />
      <h2 className="font-display text-xl font-medium">{title}</h2>
      <p className="max-w-md text-sm text-ink-muted">{getErrorMessage(error)}</p>
      <Button variant="secondary" className="mt-2" disabled={retrying} onClick={onRetry}>
        {retrying ? 'Retrying…' : 'Try again'}
      </Button>
    </div>
  );
}

export function ProjectsListSkeleton() {
  return (
    <div
      aria-busy
      aria-label="Loading projects"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-2.5 rounded-full" />
            <Skeleton className="h-5 w-40" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="mt-1 h-6 w-24 rounded-full" />
        </div>
      ))}
    </div>
  );
}
