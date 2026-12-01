import type { Metadata } from 'next';

import { ManualEntryButton, TimeEntries } from '@/components/time/time-entries';
import { WeekOverview } from '@/components/time/week-overview';
import { TimerCard } from '@/components/timer/timer-card';

export const metadata: Metadata = { title: 'Time tracking' };

/**
 * docs/design Time.html: the timer, this week (per day and per project), then
 * every entry. Entry filters live in the URL
 * (?project=&from=YYYY-MM-DD&to=YYYY-MM-DD&billable=true&page=).
 */
export default function TimePage() {
  return (
    <>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-[1_1_300px] font-display text-[34px] leading-tight font-normal">
          Time tracking
        </h1>
        <ManualEntryButton />
      </header>
      <TimerCard />
      <WeekOverview />
      <TimeEntries />
    </>
  );
}
