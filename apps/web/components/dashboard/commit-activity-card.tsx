'use client';

import { useGetAnalyticsCommits, useGetGithubStatus } from '@pm/api-client';
import { format, parseISO } from 'date-fns';
import Link from 'next/link';

import { ProjectDot } from '@/components/projects/project-dot';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { WidgetShell } from '@/components/widget-shell';
import { level, LILAC_LEVELS } from '@/lib/heat';

const DAYS = 30;
const CELL = 12;
const GAP = 3;

const plural = (n: number, word: string) =>
  `${n.toLocaleString('en-GB')} ${word}${n === 1 ? '' : 's'}`;

/**
 * Commits per project per day over the last 30 days, in GitHub's lilac
 * scale (Main.html's heatmap band). Rows are projects with a commit in the
 * window; the server fills every day, so this only draws. Days are in your
 * time zone, as on the project GitHub tab.
 */
export function CommitActivityCard({ className }: { className?: string }) {
  const status = useGetGithubStatus();
  const connected = status.data?.connected === true;
  const activity = useGetAnalyticsCommits(
    { days: DAYS },
    { query: { enabled: connected, staleTime: 60_000 } },
  );

  if (status.data && !connected) {
    return (
      <WidgetShell title="Commit activity" className={className}>
        <p className="text-sm text-ink-muted">
          Connect GitHub to see commits by project.{' '}
          <Link href="/settings/integrations" className="text-ink underline underline-offset-4">
            Integrations
          </Link>
        </p>
      </WidgetShell>
    );
  }

  const data = activity.data;
  const hasData = (data?.total ?? 0) > 0;

  return (
    <WidgetShell
      title="Commit activity"
      className={className}
      action={
        data && hasData ? (
          <span className="text-xs text-ink-muted">
            {plural(data.total, 'commit')} · {plural(data.projects.length, 'project')}
          </span>
        ) : undefined
      }
      description={`Last ${String(DAYS)} days`}
      isLoading={status.isPending || (connected && activity.isPending)}
      isError={(status.isError && !status.data) || (activity.isError && !activity.data)}
      error={status.error ?? activity.error}
      onRetry={() => {
        void (status.isError ? status.refetch() : activity.refetch());
      }}
      retrying={status.isRefetching || activity.isRefetching}
      isEmpty={!hasData}
      emptyState={`No commits in the last ${String(DAYS)} days in your linked repos.`}
      skeleton={<Skeleton className="h-[120px] w-full rounded-[12px]" />}
    >
      {data && hasData && (
        <>
          <div className="overflow-x-auto pb-1">
            <div
              role="img"
              aria-label={`Commits per project over the last ${String(DAYS)} days: ${data.projects
                .map((p, i) => `${p.name} ${String(data.cells[i].reduce((a, b) => a + b, 0))}`)
                .join(', ')}.`}
              className="inline-grid items-center"
              style={{ gridTemplateColumns: 'minmax(0, 120px) auto', columnGap: 10, rowGap: GAP }}
            >
              {data.projects.map((p, pi) => (
                <Row
                  key={p.id}
                  project={p}
                  cells={data.cells[pi]}
                  days={data.days}
                  max={data.max}
                />
              ))}
              <span />
              <div className="flex justify-between pt-1 text-[11px] text-ink-faint" aria-hidden>
                <span>{format(parseISO(data.days[0]), 'd MMM')}</span>
                <span>Today</span>
              </div>
            </div>
          </div>
          <Legend />
        </>
      )}
    </WidgetShell>
  );
}

function Row({
  project,
  cells,
  days,
  max,
}: {
  project: { id: string; name: string; color: string | null };
  cells: number[];
  days: string[];
  max: number;
}) {
  return (
    <>
      <span
        className="flex min-w-0 items-center gap-1.5 text-xs text-ink-muted"
        title={project.name}
      >
        <ProjectDot color={project.color} />
        <span className="truncate">{project.name}</span>
      </span>
      <div className="flex" style={{ gap: GAP }} aria-hidden>
        {cells.map((count, di) => (
          <Tooltip key={days[di]}>
            <TooltipTrigger asChild>
              <span
                className="block shrink-0 rounded-[3px]"
                style={{ width: CELL, height: CELL, background: LILAC_LEVELS[level(count, max)] }}
              />
            </TooltipTrigger>
            <TooltipContent side="top">
              <span className="font-medium">{project.name}</span> ·{' '}
              {format(parseISO(days[di]), 'EEE d MMM')} · {plural(count, 'commit')}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </>
  );
}

function Legend() {
  return (
    <div className="flex items-center gap-1.5 text-xs text-ink-faint" aria-hidden>
      Less
      {LILAC_LEVELS.map((c) => (
        <span key={c} className="block size-3 rounded-[3px]" style={{ background: c }} />
      ))}
      More
    </div>
  );
}
