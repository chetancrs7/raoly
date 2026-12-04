import { z } from 'zod';

import { zIsoDateTime } from '../common';

/** When the weekly digest goes out: Sunday 18:00 in your own time zone (Settings.html). */
export const DIGEST_SCHEDULE = { weekday: 0, hour: 18, label: 'Sunday 18:00' } as const;

/** The week a digest covers: Monday 00:00 to the next Monday 00:00, in your time zone. */
export const zDigestWeek = z.object({
  from: zIsoDateTime,
  to: zIsoDateTime,
  /** "30 Nov – 6 Dec 2026". */
  label: z.string(),
  /** ISO week of its Monday, "2026-W49": one scheduled digest per week. */
  isoWeek: z.string(),
});
export type DigestWeek = z.infer<typeof zDigestWeek>;

/** POST /weekly-digest/preview: what was sent. */
export const zDigestPreviewResponse = z.object({
  week: zDigestWeek,
  totalMinutes: z.number().int().nonnegative(),
  billableMinutes: z.number().int().nonnegative(),
  completedTaskCount: z.number().int().nonnegative(),
  overdueTaskCount: z.number().int().nonnegative(),
  upcomingMeetingCount: z.number().int().nonnegative(),
  sentTo: z.string(),
  emailLogId: z.string(),
});
export type DigestPreviewResponse = z.infer<typeof zDigestPreviewResponse>;

/** GET /weekly-digest/settings. */
export const zDigestSettings = z.object({
  /** The Settings → Notifications switch; on until you turn it off. */
  weeklyDigest: z.boolean(),
  /** The zone the schedule follows (from your browser; UTC until one reports in). */
  timeZone: z.string(),
  /** The next scheduled send, when on. */
  nextSendAt: zIsoDateTime.nullable(),
  /** The last digest that went out, scheduled or preview. */
  lastSentAt: zIsoDateTime.nullable(),
});
export type DigestSettings = z.infer<typeof zDigestSettings>;

/** PUT /weekly-digest/settings. */
export const zUpdateDigestSettingsInput = z.strictObject({
  weeklyDigest: z.boolean(),
});
export type UpdateDigestSettingsInput = z.infer<typeof zUpdateDigestSettingsInput>;
