'use client';

import type { DashboardWidgetId } from '@pm/shared';
import type { ComponentType } from 'react';

import { AuditLogCard } from '@/components/audit/audit-log-card';

import { CalendarCard } from './calendar-card';
import { ComingUpCard } from './coming-up-card';
import { CommitActivityCard } from './commit-activity-card';
import { DueTodayCard } from './due-today-card';
import { PrepareForCard } from './prepare-for-card';
import { ProjectHealthCard } from './project-health-card';
import { TimerWidget } from './timer-widget';
import { TodayStats } from './today-stats';
import { TrackedTimeHeatmap } from './tracked-time-heatmap';
import { WorkHoursCard } from './work-hours-card';

export interface WidgetMeta {
  /** What the edit chrome and its buttons call the widget. */
  label: string;
  /**
   * Its fixed width in the dashboard's wrapping flow, from docs/design
   * Main.html: the timer takes two parts to Today's one, Due today three to
   * a right-column card's two, the 12-month heatmap a whole row, the two
   * pattern cards half each. Not user-adjustable.
   */
  width: string;
  Component: ComponentType;
}

function RecentActivityCard() {
  return <AuditLogCard title="Recent activity" />;
}

const SIDE = 'flex-[2_1_440px]';

/**
 * Every dashboard widget: what it renders and how wide it sits. The order
 * comes from the saved layout (DASHBOARD_WIDGET_IDS in @pm/shared is the
 * default). A new widget is an id there plus an entry here.
 */
export const WIDGET_REGISTRY: Record<DashboardWidgetId, WidgetMeta> = {
  'timer-banner': { label: 'Timer', width: 'flex-[2_1_460px]', Component: TimerWidget },
  summary: { label: 'Today', width: 'flex-[1_1_300px]', Component: TodayStats },
  overdue: { label: 'Due today', width: 'flex-[3_1_520px]', Component: DueTodayCard },
  events: { label: 'Calendar', width: SIDE, Component: CalendarCard },
  'prepare-for': { label: 'Prepare for', width: SIDE, Component: PrepareForCard },
  health: { label: 'Project health', width: SIDE, Component: ProjectHealthCard },
  upcoming: { label: 'Coming up', width: SIDE, Component: ComingUpCard },
  'recent-activity': { label: 'Recent activity', width: SIDE, Component: RecentActivityCard },
  'time-by-day': { label: 'Tracked time', width: 'basis-full', Component: TrackedTimeHeatmap },
  'commit-activity': {
    label: 'Commit activity',
    width: 'flex-[1_1_440px]',
    Component: CommitActivityCard,
  },
  'time-heatmap': { label: 'When you work', width: 'flex-[1_1_440px]', Component: WorkHoursCard },
};
