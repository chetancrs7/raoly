'use client';

import { useGetTimeEntrySummary } from '@pm/api-client';
import {
  addDays,
  differenceInCalendarDays,
  endOfDay,
  format,
  parseISO,
  startOfWeek,
  subWeeks,
} from 'date-fns';
import { useMemo } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { WidgetShell } from '@/components/widget-shell';
import { GREEN_LEVELS } from '@/lib/heat';
import { formatDuration } from '@/lib/time-format';
import { useNow } from '@/lib/use-now';

/** Main.html's green scale: none, then three levels up to mint. */
const LEVELS = GREEN_LEVELS;
const WEEKS = 53;
const CELL = 14;
const GAP = 4;
const ROW_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

/** 0 for nothing, then under 2h, under 4h, 4h or more. */
function level(minutes: number): number {
  if (minutes <= 0) return 0;
  if (minutes < 120) return 1;
  if (minutes < 240) return 2;
  return 3;
}

interface Cell {
  key: string;
  date: Date;
  minutes: number;
}

/**
 * Main.html "Tracked time — last 12 months": one square per day, weeks as
 * columns (Sunday on top), shaded by hours tracked. Totals come from the
 * summary endpoint grouped by day, whose days are UTC: an entry started just
 * before or after midnight can land on the neighbouring square.
 */
export function TrackedTimeHeatmap() {
  const now = useNow();
  const startIso = now ? startOfWeek(subWeeks(now, WEEKS - 1)).toISOString() : '';
  const summary = useGetTimeEntrySummary(
    {
      from: startIso,
      to: endOfDay(now ?? new Date(0)).toISOString(),
      groupBy: 'day',
    },
    { query: { enabled: now !== null } },
  );

  const data = summary.data;
  const { weeks, months } = useMemo(() => {
    if (!now) return { weeks: [] as Cell[][], months: [] as { col: number; label: string }[] };
    const start = parseISO(startIso);
    const byDay = new Map((data?.buckets ?? []).map((b) => [b.key, b.totalMinutes]));
    const days = differenceInCalendarDays(now, start) + 1;
    const cols: Cell[][] = [];
    for (let i = 0; i < days; i++) {
      const date = addDays(start, i);
      const key = format(date, 'yyyy-MM-dd');
      const week = Math.floor(i / 7);
      (cols[week] ??= []).push({ key, date, minutes: byDay.get(key) ?? 0 });
    }
    // A month label over the first column that starts in it.
    const labels: { col: number; label: string }[] = [];
    let previous = '';
    cols.forEach((col, i) => {
      const month = format(col[0].date, 'MMM');
      if (month !== previous) labels.push({ col: i, label: month });
      previous = month;
    });
    // Drop a first label squeezed against the next one.
    if (labels.length > 1 && labels[1].col - labels[0].col < 3) labels.shift();
    return { weeks: cols, months: labels };
  }, [data, now, startIso]);

  const total = data?.totalMinutes ?? 0;
  const billablePct = total > 0 ? Math.round(((data?.billableMinutes ?? 0) / total) * 100) : 0;
  const hours = Math.round(total / 60).toLocaleString('en-GB');

  return (
    <WidgetShell
      title="Tracked time — last 12 months"
      action={
        data && total > 0 ? (
          <span className="text-xs text-ink-muted">
            {hours} h · {billablePct}% billable
          </span>
        ) : undefined
      }
      isLoading={now === null || summary.isPending}
      isError={summary.isError && !summary.data}
      error={summary.error}
      onRetry={() => void summary.refetch()}
      retrying={summary.isRefetching}
      skeleton={<Skeleton className="h-[150px] w-full rounded-[12px]" />}
    >
      <div className="overflow-x-auto pb-1">
        <div
          role="img"
          aria-label={
            total > 0
              ? `Tracked time per day over the last 12 months: ${formatDuration(total)} in total, ${String(billablePct)}% billable.`
              : 'No time tracked in the last 12 months.'
          }
          className="inline-flex flex-col gap-1.5"
        >
          <div className="relative h-4 text-[11px] text-ink-faint" style={{ marginLeft: 32 }}>
            {months.map((m) => (
              <span key={m.col} className="absolute" style={{ left: m.col * (CELL + GAP) }}>
                {m.label}
              </span>
            ))}
          </div>
          <div className="flex gap-1.5">
            <div
              className="grid w-[26px] text-[10px] leading-[14px] text-ink-faint"
              style={{ gridTemplateRows: `repeat(7, ${String(CELL)}px)`, rowGap: GAP }}
              aria-hidden
            >
              {ROW_LABELS.map((l, i) => (
                <span key={i}>{l}</span>
              ))}
            </div>
            <div className="flex" style={{ gap: GAP }}>
              {weeks.map((col, i) => (
                <div key={i} className="flex flex-col" style={{ gap: GAP }}>
                  {col.map((c) => (
                    <span
                      key={c.key}
                      title={`${format(c.date, 'EEE d MMM yyyy')}: ${c.minutes > 0 ? formatDuration(c.minutes) : 'nothing tracked'}`}
                      className="block rounded-[3px]"
                      style={{ width: CELL, height: CELL, background: LEVELS[level(c.minutes)] }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-1.5 text-xs text-ink-faint" aria-hidden>
        Less
        {LEVELS.map((c) => (
          <span key={c} className="block size-3 rounded-[3px]" style={{ background: c }} />
        ))}
        More
      </div>
    </WidgetShell>
  );
}
