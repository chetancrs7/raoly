'use client';

import { useGetTimeEntrySummary, useListTasks } from '@pm/api-client';
import { endOfDay, endOfWeek, isSameDay, parseISO, startOfDay, startOfWeek } from 'date-fns';
import { useMemo } from 'react';

import { usePomodoroEntries } from '@/components/pomodoro/pomodoro-stats';
import { Skeleton } from '@/components/ui/skeleton';
import { WidgetShell } from '@/components/widget-shell';
import { computePomodoroStats } from '@/lib/pomodoro-stats';
import { formatDuration } from '@/lib/time-format';
import { useNow } from '@/lib/use-now';

import { useDueByToday } from './task-queries';

const plural = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/**
 * Main.html "Today" tiles: Tracked, Billable, Pomodoros, Tasks done. One
 * widget over five small queries; it waits for all of them, and Retry
 * refetches only those that failed.
 */
export function TodayStats({ className }: { className?: string }) {
  const now = useNow();
  const enabled = now !== null;
  const range = (from: Date, to: Date) => ({
    from: from.toISOString(),
    to: to.toISOString(),
    groupBy: 'source' as const,
  });
  const day = now ?? new Date(0);

  const today = useGetTimeEntrySummary(range(startOfDay(day), endOfDay(day)), {
    query: { enabled },
  });
  const week = useGetTimeEntrySummary(
    range(startOfWeek(day, { weekStartsOn: 1 }), endOfWeek(day, { weekStartsOn: 1 })),
    { query: { enabled } },
  );
  const pomodoros = usePomodoroEntries();
  // Tasks have no "completed since" filter; recent done tasks, then today's.
  const done = useListTasks({ status: 'done', pageSize: 100 }, { query: { enabled } });
  const due = useDueByToday(now);

  const queries = [today, week, pomodoros, done, due.query];
  const pomodoroStats = useMemo(
    () => computePomodoroStats(pomodoros.data ?? [], now ?? undefined),
    [pomodoros.data, now],
  );

  const tracked = today.data?.totalMinutes ?? 0;
  const billable = today.data?.billableMinutes ?? 0;
  const doneToday = (done.data?.items ?? []).filter(
    (t) => t.completedAt && now && isSameDay(parseISO(t.completedAt), now),
  ).length;

  const tiles = [
    {
      label: 'Tracked',
      value: formatDuration(tracked),
      sub: `${formatDuration(week.data?.totalMinutes ?? 0)} this week`,
    },
    {
      label: 'Billable',
      value: formatDuration(billable),
      sub: tracked > 0 ? `${String(Math.round((billable / tracked) * 100))}%` : 'no time yet',
    },
    {
      label: 'Pomodoros',
      value: String(pomodoroStats.todayCount),
      sub:
        pomodoroStats.streakDays > 0
          ? `streak ${plural(pomodoroStats.streakDays, 'day', 'days')}`
          : 'no streak yet',
    },
    {
      label: 'Tasks done',
      value: String(doneToday),
      sub: `${String(due.tasks.length)} left`,
    },
  ];

  return (
    <WidgetShell
      title="Today"
      isLoading={!enabled || queries.some((q) => q.isPending)}
      isError={queries.some((q) => q.isError && !q.data)}
      error={queries.find((q) => q.isError)?.error}
      onRetry={() => {
        for (const q of queries) if (q.isError) void q.refetch();
      }}
      retrying={queries.some((q) => q.isRefetching)}
      skeleton={
        <div className="flex flex-wrap gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[92px] flex-[1_1_110px] rounded-[16px]" />
          ))}
        </div>
      }
      className={className}
    >
      <dl className="flex flex-wrap gap-3">
        {tiles.map((t) => (
          <div key={t.label} className="flex-[1_1_110px] rounded-[16px] bg-raised p-3.5">
            <dt className="text-xs text-ink-muted">{t.label}</dt>
            <dd className="mt-1 font-display text-[26px] leading-tight font-normal tabular-nums">
              {t.value}
            </dd>
            <dd className="text-xs text-ink-faint">{t.sub}</dd>
          </div>
        ))}
      </dl>
    </WidgetShell>
  );
}
