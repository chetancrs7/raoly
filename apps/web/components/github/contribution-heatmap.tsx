'use client';

import type { GithubHeatmapDay } from '@pm/shared';
import { addDays, eachDayOfInterval, format, startOfWeek, subWeeks } from 'date-fns';
import { useMemo } from 'react';

import { level, LILAC_LEVELS } from './github-ui';

const WEEKS = 13;
const DAY_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

/**
 * Main.html's contribution grid for one project: the last 13 weeks, a
 * column per week (Monday on top), lilac by how busy the day was. Dates are
 * the API's, already in your time zone. Plain CSS grid, no chart library.
 */
export function ContributionHeatmap({ days }: { days: GithubHeatmapDay[] }) {
  const { columns, months, max } = useMemo(() => {
    const byDate = new Map(days.map((d) => [d.date, d.count]));
    const today = new Date();
    const start = subWeeks(startOfWeek(today, { weekStartsOn: 1 }), WEEKS - 1);
    const cols: { date: string; count: number; future: boolean }[][] = [];
    for (const day of eachDayOfInterval({ start, end: addDays(start, WEEKS * 7 - 1) })) {
      const i = Math.floor((day.getTime() - start.getTime()) / (7 * 86_400_000));
      const date = format(day, 'yyyy-MM-dd');
      (cols[i] ??= []).push({ date, count: byDate.get(date) ?? 0, future: day > today });
    }
    // A month label over the first week that starts in it.
    const labels = cols.map((c, i) => {
      const first = c[0]?.date ?? '';
      const prev = cols[i - 1]?.[0]?.date ?? '';
      return i === 0 || first.slice(5, 7) !== prev.slice(5, 7)
        ? format(new Date(`${first}T00:00:00`), 'MMM')
        : '';
    });
    return { columns: cols, months: labels, max: Math.max(0, ...days.map((d) => d.count)) };
  }, [days]);

  return (
    <div className="overflow-x-auto">
      <div className="inline-flex flex-col gap-1.5">
        <div className="flex gap-1 pl-8 text-[11px] text-ink-faint" aria-hidden>
          {months.map((m, i) => (
            <span key={i} className="w-3 overflow-visible whitespace-nowrap">
              {m}
            </span>
          ))}
        </div>
        <div className="flex gap-1.5">
          <div
            className="grid w-[26px] grid-rows-[repeat(7,12px)] gap-1 text-[10px] text-ink-faint"
            aria-hidden
          >
            {DAY_LABELS.map((l, i) => (
              <span key={i} className="leading-3">
                {l}
              </span>
            ))}
          </div>
          <div
            role="img"
            aria-label={`Commits per day over the last ${String(WEEKS)} weeks: ${String(days.reduce((s, d) => s + d.count, 0))} in total`}
            className="grid grid-flow-col grid-rows-[repeat(7,12px)] gap-1"
            style={{ gridAutoColumns: '12px' }}
          >
            {columns.flat().map((d) => (
              <span
                key={d.date}
                title={
                  d.future
                    ? undefined
                    : `${String(d.count)} ${d.count === 1 ? 'commit' : 'commits'} on ${format(new Date(`${d.date}T00:00:00`), 'EEE d MMM')}`
                }
                className="rounded-[3px]"
                style={{ background: d.future ? 'transparent' : LILAC_LEVELS[level(d.count, max)] }}
              />
            ))}
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-ink-faint" aria-hidden>
          Less
          {LILAC_LEVELS.map((c) => (
            <span key={c} className="size-3 rounded-[3px]" style={{ background: c }} />
          ))}
          More
        </div>
      </div>
    </div>
  );
}
