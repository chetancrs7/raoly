'use client';

import { useGetProjectsHealthSummary } from '@pm/api-client';
import { ArrowDown, ArrowUp } from 'lucide-react';
import Link from 'next/link';

import { HEALTH_LOOK } from '@/components/health/health-ui';
import { Skeleton } from '@/components/ui/skeleton';
import { WidgetShell } from '@/components/widget-shell';

/**
 * Project health at a glance: the five active projects that need attention
 * most (lowest score first), each with its change over the last week.
 */
export function ProjectHealthCard({ className }: { className?: string }) {
  const summary = useGetProjectsHealthSummary({ query: { staleTime: 60_000 } });
  const rows = (summary.data?.projects ?? []).slice(0, 5);

  return (
    <WidgetShell
      title="Project health"
      href="/projects"
      linkLabel="Projects"
      className={className}
      isLoading={summary.isPending}
      isError={summary.isError}
      error={summary.error}
      onRetry={() => void summary.refetch()}
      retrying={summary.isRefetching}
      isEmpty={rows.length === 0}
      emptyState="No active projects yet."
      skeleton={
        <div className="flex flex-col gap-2.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </div>
      }
    >
      <ul className="flex flex-col">
        {rows.map((p) => (
          <li
            key={p.projectId}
            className="flex items-center gap-2.5 border-t border-divider py-2 first:border-t-0"
          >
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full"
              style={{ background: p.projectColor ?? 'var(--color-ink-faint)' }}
            />
            <Link
              href={`/projects/${p.projectId}?tab=health`}
              className="min-w-0 flex-1 truncate text-sm underline-offset-4 hover:underline"
              title={p.weakest ?? undefined}
            >
              {p.projectName}
            </Link>
            <Delta delta={p.delta7d} />
            <span
              className={`w-8 text-right font-display text-lg tabular-nums ${HEALTH_LOOK[p.scoreLabel].textClass}`}
              aria-label={`${String(p.score)}, ${HEALTH_LOOK[p.scoreLabel].text}`}
            >
              {p.score}
            </span>
          </li>
        ))}
      </ul>
    </WidgetShell>
  );
}

function Delta({ delta }: { delta: number }) {
  if (delta === 0)
    return (
      <span className="w-9 text-right text-xs text-ink-faint" aria-label="No change this week">
        –
      </span>
    );
  const up = delta > 0;
  return (
    <span
      className={`flex w-9 items-center justify-end text-xs tabular-nums ${up ? 'text-mint' : 'text-coral'}`}
      aria-label={`${up ? 'Up' : 'Down'} ${String(Math.abs(delta))} this week`}
    >
      {up ? (
        <ArrowUp className="size-3" aria-hidden />
      ) : (
        <ArrowDown className="size-3" aria-hidden />
      )}
      {Math.abs(delta)}
    </span>
  );
}
