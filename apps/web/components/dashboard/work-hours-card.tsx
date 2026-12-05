'use client';

import { useGetAnalyticsTimeHeatmap } from '@pm/api-client';

import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { WidgetShell } from '@/components/widget-shell';
import { GREEN_LEVELS, level } from '@/lib/heat';
import { formatDuration } from '@/lib/time-format';
import { useBrowserTimeZone } from '@/lib/use-browser-time-zone';

const WEEKS = 8;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const CELL = 12;
const GAP = 3;

const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

/**
 * "When you work": minutes tracked per weekday and hour over the last 8 weeks,
 * in the browser's time zone, in Main.html's green scale. Each cell is the
 * total over the window, not an average. Hours are labelled every 3.
 */
export function WorkHoursCard({ className }: { className?: string }) {
  const timeZone = useBrowserTimeZone();
  const heatmap = useGetAnalyticsTimeHeatmap(
    { weeks: WEEKS, timezone: timeZone ?? undefined },
    { query: { enabled: timeZone !== null, staleTime: 5 * 60_000 } },
  );
  const data = heatmap.data;
  const hasData = (data?.totalMinutes ?? 0) > 0;

  return (
    <WidgetShell
      title="When you work"
      className={className}
      description={`Last ${String(WEEKS)} weeks${data ? ` · ${data.timezone.replace(/_/g, ' ')}` : ''}`}
      action={
        data && hasData ? (
          <span className="text-xs text-ink-muted">
            {formatDuration(data.totalMinutes)} tracked
          </span>
        ) : undefined
      }
      isLoading={timeZone === null || heatmap.isPending}
      isError={heatmap.isError && !heatmap.data}
      error={heatmap.error}
      onRetry={() => void heatmap.refetch()}
      retrying={heatmap.isRefetching}
      isEmpty={!hasData}
      emptyState="Track some time to see when you usually work."
      skeleton={<Skeleton className="h-[140px] w-full rounded-[12px]" />}
    >
      {data && hasData && (
        <>
          <div className="overflow-x-auto pb-1">
            <div
              role="img"
              aria-label={`Time tracked by weekday and hour over the last ${String(data.weeksCount)} weeks: ${formatDuration(data.totalMinutes)} in total. Busiest: ${busiest(data.grid)}.`}
              className="inline-grid items-center"
              style={{ gridTemplateColumns: '32px auto', rowGap: GAP }}
            >
              <span />
              <div className="flex text-[10px] text-ink-faint" style={{ gap: GAP }} aria-hidden>
                {Array.from({ length: 24 }, (_, h) => (
                  <span key={h} className="block shrink-0" style={{ width: CELL }}>
                    {h % 3 === 0 ? h : ''}
                  </span>
                ))}
              </div>
              {data.grid.map((row, d) => (
                <Day key={DAYS[d]} day={d} row={row} max={data.max} weeks={data.weeksCount} />
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-ink-faint" aria-hidden>
            Less
            {GREEN_LEVELS.map((c) => (
              <span key={c} className="block size-3 rounded-[3px]" style={{ background: c }} />
            ))}
            More
          </div>
        </>
      )}
    </WidgetShell>
  );
}

function Day({ day, row, max, weeks }: { day: number; row: number[]; max: number; weeks: number }) {
  return (
    <>
      <span className="text-[11px] text-ink-faint" aria-hidden>
        {DAYS[day]}
      </span>
      <div className="flex" style={{ gap: GAP }} aria-hidden>
        {row.map((minutes, h) => (
          <Tooltip key={h}>
            <TooltipTrigger asChild>
              <span
                className="block shrink-0 rounded-[3px]"
                style={{ width: CELL, height: CELL, background: GREEN_LEVELS[level(minutes, max)] }}
              />
            </TooltipTrigger>
            <TooltipContent side="top">
              <span className="font-medium">
                {DAYS[day]} {hh(h)}–{hh(h + 1)}
              </span>{' '}
              ·{' '}
              {minutes > 0
                ? `${formatDuration(minutes)} over ${String(weeks)} weeks`
                : 'nothing tracked'}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </>
  );
}

/** "Tue 10:00" for the screen-reader summary. */
function busiest(grid: number[][]): string {
  let best = { d: 0, h: 0, m: -1 };
  grid.forEach((row, d) => {
    row.forEach((m, h) => {
      if (m > best.m) best = { d, h, m };
    });
  });
  return `${DAYS[best.d]} ${hh(best.h)}`;
}
