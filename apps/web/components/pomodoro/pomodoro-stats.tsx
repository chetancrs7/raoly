'use client';

import {
  getListTimeEntriesQueryKey,
  listTimeEntries,
  type ListTimeEntriesParams,
} from '@pm/api-client';
import type { TimeEntry } from '@pm/shared';
import { useQuery } from '@tanstack/react-query';
import { startOfDay, subDays } from 'date-fns';
import { useMemo } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { computePomodoroStats, STATS_WINDOW_DAYS } from '@/lib/pomodoro-stats';
import { formatDuration } from '@/lib/time-format';

const PAGE_SIZE = 100; // the API's maximum
const MAX_PAGES = 5; // 500 pomodoros in 30 days is ~17 a day

/**
 * Every pomodoro entry of the last 30 days (a page at a time; the API caps a
 * page at 100). Keyed under /time-entries, so any time mutation refetches it.
 */
export function usePomodoroEntries() {
  // Fixed for the day, so the key doesn't change on every render.
  const from = startOfDay(subDays(new Date(), STATS_WINDOW_DAYS)).toISOString();
  const params: ListTimeEntriesParams = { source: 'pomodoro', from, pageSize: PAGE_SIZE };

  return useQuery({
    queryKey: [...getListTimeEntriesQueryKey(params), 'all-pages'],
    queryFn: async ({ signal }) => {
      const items: TimeEntry[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const res = await listTimeEntries({ ...params, page }, { signal });
        items.push(...res.items);
        if (items.length >= res.total || res.items.length < PAGE_SIZE) break;
      }
      return items;
    },
  });
}

/** Focus.html's footer tiles: Today, Focused, Streak. */
export function PomodoroStats() {
  const entries = usePomodoroEntries();
  const stats = useMemo(() => computePomodoroStats(entries.data ?? []), [entries.data]);

  const tiles = [
    {
      label: 'Today',
      value: `${String(stats.todayCount)} ${stats.todayCount === 1 ? 'session' : 'sessions'}`,
      sub: `${String(stats.weekCount)} this week`,
    },
    { label: 'Focused', value: formatDuration(stats.todayMinutes), sub: 'today' },
    {
      label: 'Streak',
      value: `${String(stats.streakDays)} ${stats.streakDays === 1 ? 'day' : 'days'}`,
      sub: `last ${String(STATS_WINDOW_DAYS)} days`,
    },
  ];

  return (
    <div className="flex flex-[1_1_320px] flex-wrap gap-3" aria-label="Pomodoro stats">
      {tiles.map((t) => (
        <div
          key={t.label}
          className="min-w-[120px] flex-1 rounded-card border border-divider bg-surface/70 p-4"
        >
          <div className="text-xs text-ink-muted">{t.label}</div>
          {entries.isPending ? (
            <Skeleton className="mt-2 h-8 w-24" />
          ) : entries.isError ? (
            <div className="mt-1 font-display text-[28px] font-light text-ink-faint">—</div>
          ) : (
            <div className="mt-1 font-display text-[28px] font-light tabular-nums">{t.value}</div>
          )}
          <div className="mt-0.5 text-[11px] text-ink-faint">{t.sub}</div>
        </div>
      ))}
    </div>
  );
}
