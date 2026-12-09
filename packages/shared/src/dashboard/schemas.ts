import { z } from 'zod';

import { DASHBOARD_WIDGET_IDS, zDashboardWidget } from './widgets';

/** The dashboard's widgets, in display order, each shown or hidden. */
export const zDashboardLayout = z.object({
  widgets: z.array(zDashboardWidget),
});
export type DashboardLayout = z.infer<typeof zDashboardLayout>;

/**
 * PUT /dashboard/layout: the whole layout, every widget exactly once.
 * Zod checks the shape and the ids; the service rejects duplicates and
 * missing widgets (400 VALIDATION_ERROR, `details.missing`).
 */
export const zPutDashboardLayoutInput = z.object({
  widgets: z.array(zDashboardWidget).max(DASHBOARD_WIDGET_IDS.length * 2),
});
export type PutDashboardLayoutInput = z.infer<typeof zPutDashboardLayoutInput>;
