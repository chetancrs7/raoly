import { z } from 'zod';

/**
 * Every dashboard widget. The order here is the default order: the
 * dashboard as docs/design Main.html lays it out (timer and Today, Due
 * today beside Calendar and the right-column cards, then the patterns band).
 *
 * Adding an id: new users get it in their default layout, and users with a
 * saved layout get it appended (visible) on their next GET; reconciled by
 * the API (DashboardLayoutService), so no data migration. Removing one:
 * saved layouts drop it on the next GET.
 *
 * The web's widget registry maps each id to what it renders.
 */
export const DASHBOARD_WIDGET_IDS = [
  'timer-banner',
  'summary',
  'overdue',
  'events',
  'prepare-for',
  'health',
  'upcoming',
  'recent-activity',
  'time-by-day',
  'commit-activity',
  'time-heatmap',
] as const;

export const zDashboardWidgetId = z.enum(DASHBOARD_WIDGET_IDS);
export type DashboardWidgetId = z.infer<typeof zDashboardWidgetId>;

export const zDashboardWidget = z.object({
  id: zDashboardWidgetId,
  visible: z.boolean(),
});
export type DashboardWidget = z.infer<typeof zDashboardWidget>;

/**
 * Every widget, in order, shown. Both "no saved layout" on the API and the
 * client's Reset use this one definition.
 */
export const DEFAULT_DASHBOARD_LAYOUT: { widgets: DashboardWidget[] } = {
  widgets: DASHBOARD_WIDGET_IDS.map((id) => ({ id, visible: true })),
};
