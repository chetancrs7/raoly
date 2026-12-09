'use client';

import { useListAuditLog, useListProjects, useListTasks } from '@pm/api-client';
import type { AuditLogEntry } from '@pm/shared';
import { endOfDay, startOfDay } from 'date-fns';
import { History } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useMemo } from 'react';

import { Button } from '@/components/ui/button';
import { UrlPagination } from '@/components/url-pagination';
import { getErrorMessage } from '@/lib/api-error';
import type { AuditNames } from '@/lib/audit';
import { formatDayHeader, localDayKey } from '@/lib/time-format';

import { AuditLogFilters, useAuditFilters } from './audit-log-filters';
import { AuditLogRow } from './audit-log-row';
import { AuditLogSkeleton } from './audit-log-skeleton';

const PAGE_SIZE = 50;

/** /settings/audit: filters, then every change grouped by local day, newest first. */
export function AuditLog() {
  const f = useAuditFilters();
  const pathname = usePathname();
  const sp = useSearchParams();
  const log = useListAuditLog({
    entity: f.entity ?? undefined,
    action: f.action ?? undefined,
    from: f.range ? startOfDay(f.range.from).toISOString() : undefined,
    to: f.range ? endOfDay(f.range.to).toISOString() : undefined,
    page: f.page,
    pageSize: PAGE_SIZE,
  });
  // Names for the ids in snapshots (project, task).
  const projects = useListProjects({ pageSize: 100 });
  const tasks = useListTasks({ pageSize: 100 });

  const names = useMemo<AuditNames>(() => {
    const projectById = new Map((projects.data?.items ?? []).map((p) => [p.id, p.name]));
    const taskById = new Map((tasks.data?.items ?? []).map((t) => [t.id, t.title]));
    return { project: (id) => projectById.get(id), task: (id) => taskById.get(id) };
  }, [projects.data, tasks.data]);

  const groups = useMemo(() => {
    const byDay = new Map<string, AuditLogEntry[]>();
    for (const item of log.data?.items ?? []) {
      const key = localDayKey(item.createdAt);
      byDay.set(key, [...(byDay.get(key) ?? []), item]);
    }
    return [...byDay.entries()]; // the API returns newest first, so days are in order
  }, [log.data]);

  const hasFilters = f.entity !== null || f.action !== null || f.range !== null;
  const firstPageHref = (() => {
    const params = new URLSearchParams(sp.toString());
    params.delete('page');
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  })();

  return (
    <section className="flex min-w-0 flex-col gap-3.5 rounded-card border border-border bg-surface p-5">
      <AuditLogFilters />

      {log.isPending && <AuditLogSkeleton />}
      {log.isError && !log.data && (
        <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-sm text-ink-muted">
            Couldn’t load the audit log. {getErrorMessage(log.error)}
          </p>
          <Button
            variant="secondary"
            size="sm"
            disabled={log.isRefetching}
            onClick={() => {
              void log.refetch();
            }}
          >
            {log.isRefetching ? 'Retrying…' : 'Try again'}
          </Button>
        </div>
      )}
      {log.data && groups.length === 0 && log.data.total > 0 && (
        // A page past the end, e.g. an old link after filters changed.
        <p className="py-8 text-center text-[13px] text-ink-muted">
          Nothing on this page.{' '}
          <Link href={firstPageHref} className="text-ink underline underline-offset-4">
            Go to the first page
          </Link>
        </p>
      )}
      {log.data?.total === 0 && <EmptyState hasFilters={hasFilters} />}

      {groups.map(([day, items]) => (
        <div key={day} className="flex flex-col">
          <h3 className="py-2 text-xs text-ink-faint">{formatDayHeader(day)}</h3>
          <ul className="flex flex-col gap-1.5">
            {items.map((item) => (
              <AuditLogRow key={item.id} entry={item} names={names} />
            ))}
          </ul>
        </div>
      ))}

      {log.data && log.data.totalPages > 1 && (
        <UrlPagination
          page={log.data.page}
          totalPages={log.data.totalPages}
          total={log.data.total}
          noun={log.data.total === 1 ? 'change' : 'changes'}
        />
      )}
    </section>
  );
}

function EmptyState({ hasFilters }: { hasFilters: boolean }) {
  if (hasFilters) {
    return (
      <p className="py-8 text-center text-[13px] text-ink-muted">No changes match these filters.</p>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <History className="size-8 text-ink-faint" strokeWidth={1.4} aria-hidden />
      <h3 className="font-display text-lg font-medium">Nothing yet</h3>
      <p className="max-w-xs text-[13px] text-ink-muted">
        Every task, project, dependency and time entry you change will show up here.
      </p>
    </div>
  );
}
