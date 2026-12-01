'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';

/**
 * Previous/next links that set `?page=` on the current URL, keeping the other
 * filters. Page 1 drops the param.
 */
export function UrlPagination({
  page,
  totalPages,
  total,
  noun,
}: {
  page: number;
  totalPages: number;
  total: number;
  /** "entries", "changes": what `total` counts. */
  noun: string;
}) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const href = (p: number) => {
    const params = new URLSearchParams(sp.toString());
    if (p <= 1) params.delete('page');
    else params.set('page', String(p));
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-4 pt-2">
      <p className="text-xs text-ink-muted">
        Page {page} of {totalPages} · {total} {noun}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button variant="secondary" size="icon-sm" asChild>
            <Link href={href(page - 1)} aria-label="Previous page" scroll={false}>
              <ChevronLeft strokeWidth={1.6} aria-hidden />
            </Link>
          </Button>
        ) : (
          <Button variant="secondary" size="icon-sm" disabled aria-label="Previous page">
            <ChevronLeft strokeWidth={1.6} aria-hidden />
          </Button>
        )}
        {page < totalPages ? (
          <Button variant="secondary" size="icon-sm" asChild>
            <Link href={href(page + 1)} aria-label="Next page" scroll={false}>
              <ChevronRight strokeWidth={1.6} aria-hidden />
            </Link>
          </Button>
        ) : (
          <Button variant="secondary" size="icon-sm" disabled aria-label="Next page">
            <ChevronRight strokeWidth={1.6} aria-hidden />
          </Button>
        )}
      </div>
    </nav>
  );
}
