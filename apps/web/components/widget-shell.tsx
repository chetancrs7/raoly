'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useId } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';

/**
 * One card of a page made of independent pieces (the dashboard, the /time
 * audit card): a title, an optional "All tasks →" link, and its own loading,
 * error and empty states. Each widget reads its own queries, so a slow or
 * failing one never holds up the others.
 */
export function WidgetShell({
  title,
  href,
  linkLabel = 'View all',
  description,
  action,
  isLoading = false,
  isError = false,
  error,
  onRetry,
  retrying = false,
  isEmpty = false,
  emptyState = 'Nothing here yet.',
  skeleton,
  className,
  children,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  /** A muted line under the title. */
  description?: ReactNode;
  /** Extra controls in the header, before the link. */
  action?: ReactNode;
  isLoading?: boolean;
  /** Only shown when there is nothing loaded to show. */
  isError?: boolean;
  error?: unknown;
  onRetry?: () => void;
  retrying?: boolean;
  isEmpty?: boolean;
  emptyState?: ReactNode;
  /** Replaces the default three placeholder lines. */
  skeleton?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={isLoading || undefined}
      className={cn(
        'flex min-w-0 flex-col gap-4 rounded-card border border-border bg-surface p-5',
        className,
      )}
    >
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id={headingId} className="flex-1 font-display text-lg font-medium">
            {title}
          </h2>
          {action}
          {href && (
            <Link
              href={href}
              className="inline-flex items-center gap-1 rounded-control text-[13px] text-ink-muted transition-colors duration-160 ease-raoly outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
            >
              {linkLabel}
              <ArrowRight className="size-3.5" strokeWidth={1.6} aria-hidden />
            </Link>
          )}
        </div>
        {description && <p className="text-xs text-ink-muted">{description}</p>}
      </div>

      {isLoading ? (
        (skeleton ?? <WidgetSkeleton />)
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-[13px] text-ink-muted">
            Couldn’t load this. {getErrorMessage(error)}
          </p>
          {onRetry && (
            <Button variant="secondary" size="sm" disabled={retrying} onClick={onRetry}>
              {retrying ? 'Retrying…' : 'Retry'}
            </Button>
          )}
        </div>
      ) : isEmpty ? (
        <div className="text-[13px] text-ink-muted">{emptyState}</div>
      ) : (
        children
      )}
    </section>
  );
}

function WidgetSkeleton() {
  return (
    <div className="flex flex-col gap-2.5" aria-label="Loading">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}
