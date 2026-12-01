'use client';

import { useGetTimeEntrySummary, useListProjects, useListTimeEntries } from '@pm/api-client';
import { addDays, endOfWeek, format, startOfWeek } from 'date-fns';
import { useMemo, useState } from 'react';

import { ProjectDot } from '@/components/projects/project-dot';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDuration, formatHoursShort, localDayKey } from '@/lib/time-format';

/** Monday-to-Sunday in the browser's time zone (weeks start on Monday). */
function useThisWeek() {
  // Fixed for the page's lifetime so query keys stay stable.
  const [range] = useState(() => {
    const now = new Date();
    const start = startOfWeek(now, { weekStartsOn: 1 });
    return {
      start,
      from: start.toISOString(),
      to: endOfWeek(now, { weekStartsOn: 1 }).toISOString(),
    };
  });
  return range;
}

const BAR_MAX_PX = 140;

/**
 * Time.html's "This week" card (billable vs non-billable bar per day) and
 * "By project" card. Days are the viewer's local days, so the bars are
 * built from the week's entries; the totals and the per-project split come
 * from the summary endpoint.
 */
export function WeekOverview() {
  const week = useThisWeek();
  const summary = useGetTimeEntrySummary({ from: week.from, to: week.to, groupBy: 'project' });
  const entries = useListTimeEntries({ from: week.from, to: week.to, pageSize: 100 });
  const projects = useListProjects({ pageSize: 100 });

  const days = useMemo(() => {
    const byDay = new Map<string, { billable: number; other: number }>();
    for (const e of entries.data?.items ?? []) {
      const key = localDayKey(e.startedAt);
      const d = byDay.get(key) ?? { billable: 0, other: 0 };
      if (e.isBillable) d.billable += e.durationMinutes;
      else d.other += e.durationMinutes;
      byDay.set(key, d);
    }
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(week.start, i);
      const d = byDay.get(format(date, 'yyyy-MM-dd')) ?? { billable: 0, other: 0 };
      return { label: format(date, 'EEE'), long: format(date, 'EEEE d MMMM'), ...d };
    });
  }, [entries.data, week.start]);

  const maxDay = Math.max(60, ...days.map((d) => d.billable + d.other));
  const buckets = summary.data?.buckets ?? [];
  const maxProject = Math.max(1, ...buckets.map((b) => b.totalMinutes));
  const colorOf = (id: string) => projects.data?.items.find((p) => p.id === id)?.color ?? null;

  return (
    <div className="flex flex-wrap gap-5">
      <section className="flex min-w-0 flex-[3_1_520px] flex-col gap-3.5 rounded-card border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex-1 font-display text-lg font-medium">This week</h2>
          {summary.data ? (
            <span className="text-[13px] text-ink-muted">
              {formatDuration(summary.data.totalMinutes)} total ·{' '}
              {formatDuration(summary.data.billableMinutes)} billable
            </span>
          ) : (
            <Skeleton className="h-4 w-44" />
          )}
        </div>
        {entries.isPending ? (
          <Skeleton className="h-[180px] w-full" />
        ) : (
          <ol aria-label="Hours per day this week" className="flex h-[180px] items-end gap-3.5">
            {days.map((d) => {
              const total = d.billable + d.other;
              return (
                <li
                  key={d.label}
                  aria-label={`${d.long}: ${total ? formatDuration(total) : 'nothing'}${total ? `, ${formatDuration(d.billable)} billable` : ''}`}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                >
                  <span aria-hidden className="text-[11px] text-ink-muted">
                    {formatHoursShort(total)}
                  </span>
                  <div
                    aria-hidden
                    className="flex w-full max-w-11 flex-col overflow-hidden rounded-[8px]"
                  >
                    <div
                      className="bg-[#4A4A4A] transition-[height] duration-240 ease-raoly"
                      style={{ height: `${String((d.other / maxDay) * BAR_MAX_PX)}px` }}
                    />
                    <div
                      className="bg-mint transition-[height] duration-240 ease-raoly"
                      style={{ height: `${String((d.billable / maxDay) * BAR_MAX_PX)}px` }}
                    />
                  </div>
                  <span aria-hidden className="text-xs text-ink-muted">
                    {d.label}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <div aria-hidden className="flex gap-4 text-xs text-ink-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-mint" /> Billable
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-[#4A4A4A]" /> Non-billable
          </span>
        </div>
      </section>

      <section className="flex min-w-0 flex-[2_1_320px] flex-col gap-3.5 rounded-card border border-border bg-surface p-5">
        <h2 className="font-display text-lg font-medium">By project</h2>
        {summary.isPending && <Skeleton className="h-24 w-full" />}
        {summary.isSuccess && buckets.length === 0 && (
          <p className="text-[13px] text-ink-muted">Nothing tracked this week yet.</p>
        )}
        <ul className="flex flex-col gap-3">
          {buckets.map((b) => (
            <li key={b.key} className="flex items-center gap-2.5 text-[13px]">
              <ProjectDot color={colorOf(b.key)} />
              <span className="min-w-0 flex-1 truncate">{b.label}</span>
              <span className="text-ink-muted tabular-nums">{formatDuration(b.totalMinutes)}</span>
              <span
                aria-hidden
                className="h-1.5 w-[90px] overflow-hidden rounded-full bg-[#262626]"
              >
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${String((b.totalMinutes / maxProject) * 100)}%`,
                    backgroundColor: colorOf(b.key) ?? 'var(--raoly-ink-faint)',
                  }}
                />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
