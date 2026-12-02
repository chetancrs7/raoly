'use client';

import Link from 'next/link';

import { Skeleton } from '@/components/ui/skeleton';
import { WidgetShell } from '@/components/widget-shell';
import { useNow } from '@/lib/use-now';

import { DashboardTaskRow } from './dashboard-task-row';
import { useDueByToday, useProjectLookup } from './task-queries';

const SHOWN = 6;

/** Main.html "Due today": open tasks due today, overdue ones first. */
export function DueTodayCard({ className }: { className?: string }) {
  const now = useNow();
  const { query, tasks } = useDueByToday(now);
  const project = useProjectLookup();
  const more = tasks.length - SHOWN;

  return (
    <WidgetShell
      title="Due today"
      href="/tasks?when=today"
      linkLabel="All tasks"
      isLoading={now === null || query.isPending}
      isError={query.isError && !query.data}
      error={query.error}
      onRetry={() => void query.refetch()}
      retrying={query.isRefetching}
      isEmpty={tasks.length === 0}
      emptyState="Nothing due today. Nice."
      skeleton={<RowsSkeleton />}
      className={className}
    >
      {now && (
        <ul className="flex flex-col">
          {tasks.slice(0, SHOWN).map((t) => (
            <DashboardTaskRow key={t.id} task={t} project={project(t.projectId)} now={now} />
          ))}
        </ul>
      )}
      {more > 0 && (
        <Link
          href="/tasks?when=overdue"
          className="w-fit text-xs text-ink-muted underline-offset-4 hover:text-ink hover:underline"
        >
          {more} more due or overdue
        </Link>
      )}
    </WidgetShell>
  );
}

export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}
