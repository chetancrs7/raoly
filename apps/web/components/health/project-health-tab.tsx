'use client';

import {
  getGetProjectHealthQueryKey,
  getGetProjectsHealthSummaryQueryKey,
  useGetProjectHealth,
  useGetProjectsHealthSummary,
  useRecomputeProjectHealth,
} from '@pm/api-client';
import {
  HEALTH_SNAPSHOT_LABEL,
  type HealthComponent,
  type ProjectHealthWithHistory,
} from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict, parseISO } from 'date-fns';
import { Loader2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';

import { HealthTrend } from './health-trend';
import { HEALTH_LOOK, HealthBadge, HealthGauge } from './health-ui';

/**
 * Project.html's Health tab, laid out as docs/design Health.html: the score
 * gauge, its trend, what makes it up (each component's value, weight, the
 * points it adds and why), and every active project for comparison.
 * Weights are fixed (see the README), so there's no "edit weights" here.
 */
export function ProjectHealthTab({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const health = useGetProjectHealth(projectId);
  const recompute = useRecomputeProjectHealth();

  async function onRecompute() {
    try {
      await recompute.mutateAsync({ id: projectId });
      await Promise.all([
        qc.invalidateQueries({ queryKey: getGetProjectHealthQueryKey(projectId) }),
        qc.invalidateQueries({ queryKey: getGetProjectsHealthSummaryQueryKey() }),
      ]);
      toast.success('Health recomputed');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  if (health.isPending) {
    return (
      <div className="flex flex-col gap-5" aria-busy aria-label="Loading health">
        <div className="flex flex-wrap gap-5">
          <Skeleton className="h-[300px] flex-[1_1_300px] rounded-card" />
          <Skeleton className="h-[300px] flex-[3_1_520px] rounded-card" />
        </div>
        <Skeleton className="h-[260px] rounded-card" />
      </div>
    );
  }
  if (health.isError) {
    return (
      <p className="text-sm text-coral">
        Couldn’t load health: {getErrorMessage(health.error)}{' '}
        <button type="button" className="underline" onClick={() => void health.refetch()}>
          Try again
        </button>
      </p>
    );
  }

  const h = health.data;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-5">
        <section
          aria-label="Health score"
          className="flex min-w-0 flex-[1_1_300px] flex-col items-center justify-center gap-3.5 rounded-card border border-border bg-surface p-5"
        >
          <HealthGauge score={h.score} label={h.scoreLabel} />
          <p className="text-center text-xs text-ink-muted">
            {h.live
              ? `Snapshot ${HEALTH_SNAPSHOT_LABEL} · last ${formatDistanceToNowStrict(parseISO(h.computedAt), { addSuffix: true })}`
              : 'Not active: this is its last score, kept as it was'}
          </p>
          {h.live && (
            <Button
              variant="secondary"
              size="sm"
              disabled={recompute.isPending}
              onClick={() => void onRecompute()}
            >
              {recompute.isPending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <RefreshCw strokeWidth={1.6} aria-hidden />
              )}
              Recompute now
            </Button>
          )}
        </section>
        <HealthTrend history={h.history} />
      </div>
      <Breakdown health={h} />
      <AllProjects currentId={projectId} />
    </div>
  );
}

function Breakdown({ health }: { health: ProjectHealthWithHistory }) {
  return (
    <section
      aria-labelledby="health-breakdown"
      className="flex min-w-0 flex-col gap-3.5 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="health-breakdown" className="flex-1 font-display text-lg font-medium">
          What makes up the score
        </h2>
        <span className="text-xs text-ink-muted">
          Weighted formula · no data scores a neutral 0.70
        </span>
      </div>
      <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {health.components.map((c) => (
          <ComponentTile key={c.key} component={c} color={HEALTH_LOOK[health.scoreLabel].color} />
        ))}
      </ul>
    </section>
  );
}

function ComponentTile({ component: c, color }: { component: HealthComponent; color: string }) {
  const counted = c.weight > 0;
  return (
    <li
      className={cn('flex flex-col gap-2.5 rounded-[18px] bg-raised p-4', !counted && 'opacity-60')}
    >
      <div className="flex justify-between gap-2 text-[13px]">
        <span>{c.label}</span>
        <span className="text-ink-faint">
          {counted ? `weight ${c.weight.toFixed(2)}` : 'not counted'}
        </span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-[32px] leading-none font-light tabular-nums">
          {c.value.toFixed(2)}
        </span>
        <span className="text-xs text-ink-muted">
          {counted ? `→ adds ${(c.contribution * 100).toFixed(1)} pts` : 'weight shared out'}
          {counted && !c.present && ' · no data'}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-border" aria-hidden>
        <div
          className="h-full rounded-full"
          style={{
            width: `${String(c.value * 100)}%`,
            background: c.present ? color : 'var(--color-ink-faint)',
          }}
        />
      </div>
      <div className="text-xs text-ink-muted">{c.detail}</div>
    </li>
  );
}

/** Health.html's "All projects": every active project's score, lowest first. */
function AllProjects({ currentId }: { currentId: string }) {
  const summary = useGetProjectsHealthSummary();
  const rows = summary.data?.projects ?? [];
  if (summary.isPending || rows.length === 0) return null;
  return (
    <section
      aria-labelledby="health-all"
      className="flex min-w-0 flex-col gap-1 rounded-card border border-border bg-surface p-5"
    >
      <h2 id="health-all" className="mb-2 font-display text-lg font-medium">
        All projects
      </h2>
      <ul>
        {rows.map((p) => (
          <li
            key={p.projectId}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-divider py-2.5"
          >
            <span className="flex min-w-0 flex-[1_1_180px] items-center gap-2 text-sm">
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-full"
                style={{ background: p.projectColor ?? 'var(--color-ink-faint)' }}
              />
              {p.projectId === currentId ? (
                <span className="truncate font-medium">{p.projectName}</span>
              ) : (
                <Link
                  href={`/projects/${p.projectId}?tab=health`}
                  className="truncate underline-offset-4 hover:underline"
                >
                  {p.projectName}
                </Link>
              )}
            </span>
            <span className="w-12 text-right font-display text-[22px] tabular-nums">{p.score}</span>
            <HealthBadge label={p.scoreLabel} />
            <span className="w-14 text-xs text-ink-faint tabular-nums">
              {p.delta7d === 0
                ? ''
                : `${p.delta7d > 0 ? '+' : '−'}${String(Math.abs(p.delta7d))} / 7d`}
            </span>
            <span
              className="min-w-0 flex-[1_1_200px] truncate text-xs text-ink-muted"
              title={p.weakest ?? undefined}
            >
              {p.weakest ?? 'Nothing pulling it down'}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
