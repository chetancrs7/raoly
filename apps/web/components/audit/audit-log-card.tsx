'use client';

import { useListAuditLog } from '@pm/api-client';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { describeAuditEntry, formatAuditWhen } from '@/lib/audit';
import { cn } from '@/lib/utils';

const RECENT = 5;

/** Time.html "Audit log" card: the latest changes, one line each. */
export function AuditLogCard({ className }: { className?: string }) {
  const log = useListAuditLog({ page: 1, pageSize: RECENT });

  return (
    <aside
      aria-labelledby="audit-log-heading"
      className={cn(
        'flex min-w-0 flex-col gap-3.5 rounded-card border border-border bg-surface p-5',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <h2 id="audit-log-heading" className="flex-1 font-display text-lg font-medium">
          Audit log
        </h2>
        <Link
          href="/settings/audit"
          className="inline-flex items-center gap-0.5 rounded-control text-xs text-ink-muted transition-colors duration-160 ease-raoly outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
        >
          View all
          <ChevronRight className="size-3.5" strokeWidth={1.6} aria-hidden />
        </Link>
      </div>
      <p className="-mt-2 text-xs text-ink-muted">
        Every change to an entry is recorded and can’t be deleted.
      </p>

      {log.isPending && (
        <div aria-busy aria-label="Loading audit log" className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      )}
      {log.isError && !log.data && (
        <div role="alert" className="flex items-center gap-3 border-t border-divider pt-3">
          <p className="flex-1 text-[13px] text-ink-muted">Couldn’t load recent changes.</p>
          <Button
            variant="secondary"
            size="sm"
            disabled={log.isRefetching}
            onClick={() => {
              void log.refetch();
            }}
          >
            Retry
          </Button>
        </div>
      )}
      {log.data?.items.length === 0 && (
        <p className="border-t border-divider pt-3 text-[13px] text-ink-muted">
          No changes yet. Creating, editing or deleting an entry shows up here.
        </p>
      )}

      {log.data && log.data.items.length > 0 && (
        <ul className="flex flex-col">
          {log.data.items.map((entry) => (
            <li key={entry.id} className="flex gap-3 border-t border-divider py-2.5">
              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-butter" aria-hidden />
              <div className="min-w-0 text-[13px] leading-normal">
                <div className="break-words">{describeAuditEntry(entry)}</div>
                <time dateTime={entry.createdAt} className="text-xs text-ink-faint">
                  {formatAuditWhen(entry.createdAt)}
                </time>
              </div>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
