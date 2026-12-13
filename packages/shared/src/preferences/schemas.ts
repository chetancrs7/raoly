import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';

/** Idle thresholds: under 5 minutes is noise, over an hour is too late to help. */
export const IDLE_THRESHOLD_OPTIONS = [5, 10, 15, 30, 60] as const;
export const zIdleThreshold = z.literal(IDLE_THRESHOLD_OPTIONS);
export type IdleThreshold = z.infer<typeof zIdleThreshold>;

/** An IANA zone this runtime knows, e.g. "Indian/Mauritius". */
export const zTimeZoneName = z
  .string()
  .min(1)
  .max(64)
  .refine(
    (tz) => {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    },
    { error: 'Unknown time zone' },
  );

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export const zIsoWeekday = z.number().int().min(1).max(7);
export const zHourOfDay = z.number().int().min(0).max(23);

/**
 * Every preference's default, i.e. what a user who never opened Settings
 * gets: the digest on, Sundays at 18:00 in the zone their browser reports,
 * idle detection on after 15 minutes.
 */
export const DEFAULT_PREFERENCES = {
  timezone: null,
  digestEnabled: true,
  digestDay: 7,
  digestHour: 18,
  taskRemindersEnabled: true,
  idleDetectionEnabled: true,
  idleDetectionThresholdMinutes: 15,
} as const satisfies Omit<UserPreferences, 'userId' | 'configuredAt' | 'updatedAt'>;

/** GET/PATCH /preferences. */
export const zUserPreferences = z.object({
  userId: zId,
  /** Pinned zone for the digest; null = follow the browser. */
  timezone: zTimeZoneName.nullable(),
  digestEnabled: z.boolean(),
  digestDay: zIsoWeekday,
  digestHour: zHourOfDay,
  /** Saved for the overdue-task reminders to come; nothing sends them yet. */
  taskRemindersEnabled: z.boolean(),
  idleDetectionEnabled: z.boolean(),
  idleDetectionThresholdMinutes: zIdleThreshold,
  /** When the user first changed a preference; null = all defaults, never saved. */
  configuredAt: zIsoDateTime.nullable(),
  updatedAt: zIsoDateTime.nullable(),
});
export type UserPreferences = z.infer<typeof zUserPreferences>;

/** PATCH /preferences: any subset. `timezone: null` goes back to following the browser. */
export const zUpdatePreferencesInput = z
  .strictObject({
    timezone: zTimeZoneName.nullable(),
    digestEnabled: z.boolean(),
    digestDay: zIsoWeekday,
    digestHour: zHourOfDay,
    taskRemindersEnabled: z.boolean(),
    idleDetectionEnabled: z.boolean(),
    idleDetectionThresholdMinutes: zIdleThreshold,
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, { error: 'Nothing to update' });
export type UpdatePreferencesInput = z.infer<typeof zUpdatePreferencesInput>;

export const DIGEST_DAY_LABELS: Record<number, string> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
  7: 'Sunday',
};

/** "Sunday 18:00". */
export function digestScheduleLabel(day: number, hour: number): string {
  return `${DIGEST_DAY_LABELS[day] ?? '?'} ${String(hour).padStart(2, '0')}:00`;
}
