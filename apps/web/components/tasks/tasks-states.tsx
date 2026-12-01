'use client';

import { AlertCircle, ListChecks, SearchX } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';

/**
 * Three empties: filters that match nothing (offer to clear), an empty
 * "open" view (Tasks.html: "Nothing here — enjoy the quiet."), and no tasks
 * at all (point at the quick-add bar).
 */
export function TasksEmptyState({
  kind,
  clearHref = '/tasks',
}: {
  kind: 'filtered' | 'quiet' | 'none';
  clearHref?: string;
}) {
  if (kind === 'quiet') {
    return (
      <p className="py-10 text-center text-[13px] text-ink-muted">
        Nothing here — enjoy the quiet.
      </p>
    );
  }
  if (kind === 'filtered') {
    return (
      <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border-strong p-12 text-center">
        <SearchX className="size-8 text-ink-faint" strokeWidth={1.6} aria-hidden />
        <p className="text-sm text-ink-muted">No tasks match your filters.</p>
        <Button variant="secondary" asChild>
          <Link href={clearHref} scroll={false}>
            Clear filters
          </Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border-strong p-12 text-center">
      <ListChecks className="size-10 text-ink-faint" strokeWidth={1.4} aria-hidden />
      <h2 className="font-display text-xl font-medium">No tasks yet</h2>
      <p className="max-w-sm text-sm text-ink-muted">
        Type in “Add a task” above and press Enter to create your first one.
      </p>
    </div>
  );
}

export function TasksErrorState({
  error,
  onRetry,
  retrying = false,
}: {
  error: unknown;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-card border border-coral/30 bg-coral-tint/40 p-10 text-center"
    >
      <AlertCircle className="size-8 text-coral" strokeWidth={1.6} aria-hidden />
      <h2 className="font-display text-xl font-medium">Couldn’t load tasks</h2>
      <p className="max-w-md text-sm text-ink-muted">{getErrorMessage(error)}</p>
      <Button variant="secondary" className="mt-2" disabled={retrying} onClick={onRetry}>
        {retrying ? 'Retrying…' : 'Try again'}
      </Button>
    </div>
  );
}

export function TasksListSkeleton({ groups = 2 }: { groups?: number }) {
  return (
    <div aria-busy aria-label="Loading tasks" className="flex flex-col gap-4">
      {Array.from({ length: groups }, (_, g) => (
        <div key={g} className="rounded-card border border-border bg-surface py-2">
          <div className="flex items-center gap-2.5 px-5 py-3">
            <Skeleton className="size-3 rounded-full" />
            <Skeleton className="h-5 w-40" />
          </div>
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-start gap-3.5 border-t border-[#1F1F1F] px-5 py-3">
              <Skeleton className="size-[22px] rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-[26px] w-24 rounded-full" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * A refetch failed but earlier data is still on screen: keep showing it and
 * say so, instead of replacing the whole view with the error panel.
 */
export function StaleDataBanner({
  onRetry,
  retrying = false,
}: {
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-[14px] border border-coral/30 bg-coral-tint/40 px-4 py-2.5 text-[13px] text-ink-soft"
    >
      <AlertCircle className="size-4 shrink-0 text-coral" strokeWidth={1.6} aria-hidden />
      <span className="flex-1">Couldn’t refresh — showing the last loaded tasks.</span>
      <Button variant="ghost" size="sm" disabled={retrying} onClick={onRetry}>
        {retrying ? 'Retrying…' : 'Retry'}
      </Button>
    </div>
  );
}
