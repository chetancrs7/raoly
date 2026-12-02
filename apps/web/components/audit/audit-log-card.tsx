'use client';

import { useListAuditLog } from '@pm/api-client';

import { Skeleton } from '@/components/ui/skeleton';
import { WidgetShell } from '@/components/widget-shell';
import { describeAuditEntry, formatAuditWhen } from '@/lib/audit';

const RECENT = 5;

/**
 * Time.html "Audit log" card: the latest changes, one line each. The dashboard
 * shows the same card as "Recent activity".
 */
export function AuditLogCard({
  title = 'Audit log',
  className,
}: {
  title?: string;
  className?: string;
}) {
  const log = useListAuditLog({ page: 1, pageSize: RECENT });
  const items = log.data?.items ?? [];

  return (
    <WidgetShell
      title={title}
      href="/settings/audit"
      description="Every change to an entry is recorded and can’t be deleted."
      isLoading={log.isPending}
      isError={log.isError && !log.data}
      error={log.error}
      onRetry={() => void log.refetch()}
      retrying={log.isRefetching}
      isEmpty={items.length === 0}
      emptyState="No changes yet. Creating, editing or deleting an entry shows up here."
      skeleton={
        <div className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      }
      className={className}
    >
      <ul className="flex flex-col">
        {items.map((entry) => (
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
    </WidgetShell>
  );
}
