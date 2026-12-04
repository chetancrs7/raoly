import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { AuditLogCard } from '@/components/audit/audit-log-card';
import { CalendarCard } from '@/components/dashboard/calendar-card';
import { ComingUpCard } from '@/components/dashboard/coming-up-card';
import { DashboardHeader } from '@/components/dashboard/dashboard-header';
import { DueTodayCard } from '@/components/dashboard/due-today-card';
import { PrepareForCard } from '@/components/dashboard/prepare-for-card';
import { ProjectHealthCard } from '@/components/dashboard/project-health-card';
import { TimerWidget } from '@/components/dashboard/timer-widget';
import { TodayStats } from '@/components/dashboard/today-stats';
import { TrackedTimeHeatmap } from '@/components/dashboard/tracked-time-heatmap';
import { getServerSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Dashboard' };

/**
 * docs/design Main.html, from data that exists today: the timer and Today,
 * then Due today beside the Calendar (with Coming up and Recent activity
 * under it, and Project health: the active projects needing attention most),
 * then tracked time over 12 months (GitHub's heatmap joins it in
 * Branch 39). Every widget loads, fails and retries on its own.
 */
export default async function DashboardPage() {
  // Shared with the (app) layout's call (React cache), so no extra request.
  const session = await getServerSession();
  if (!session) redirect('/login');

  return (
    <>
      <DashboardHeader name={session.user.name} />

      <div className="flex flex-wrap gap-5">
        <TimerWidget />
        <TodayStats className="flex-[1_1_300px]" />
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <DueTodayCard className="flex-[3_1_520px]" />
        <div className="flex min-w-0 flex-[2_1_340px] flex-col gap-5">
          <CalendarCard />
          <PrepareForCard />
          <ProjectHealthCard />
          <ComingUpCard />
          <AuditLogCard title="Recent activity" />
        </div>
      </div>

      <TrackedTimeHeatmap />
    </>
  );
}
