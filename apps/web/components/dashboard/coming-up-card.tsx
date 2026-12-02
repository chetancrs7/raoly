'use client';

import { WidgetShell } from '@/components/widget-shell';
import { useNow } from '@/lib/use-now';

import { DashboardTaskRow } from './dashboard-task-row';
import { RowsSkeleton } from './due-today-card';
import { useComingUp, useProjectLookup } from './task-queries';

const SHOWN = 5;

/**
 * The next open tasks after today. Sits where Main.html has the Calendar,
 * until Google Calendar arrives (Branch 28).
 */
export function ComingUpCard({ className }: { className?: string }) {
  const now = useNow();
  const { query, tasks } = useComingUp(now);
  const project = useProjectLookup();

  return (
    <WidgetShell
      title="Coming up"
      href="/tasks?when=upcoming"
      linkLabel="Upcoming"
      isLoading={now === null || query.isPending}
      isError={query.isError && !query.data}
      error={query.error}
      onRetry={() => void query.refetch()}
      retrying={query.isRefetching}
      isEmpty={tasks.length === 0}
      emptyState="Nothing scheduled after today."
      skeleton={<RowsSkeleton rows={3} />}
      className={className}
    >
      {now && (
        <ul className="flex flex-col">
          {tasks.slice(0, SHOWN).map((t) => (
            <DashboardTaskRow key={t.id} task={t} project={project(t.projectId)} now={now} />
          ))}
        </ul>
      )}
    </WidgetShell>
  );
}
