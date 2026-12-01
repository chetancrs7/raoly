'use client';

import { z } from 'zod';

import { createStore } from './local-store';

/**
 * Timer preferences for this device (a laptop and a desktop may want
 * different ones), so they live in localStorage rather than on the server.
 * Idle thresholds are a fixed set: under 5 minutes is noise, over an hour is
 * too late to be useful.
 */
export const IDLE_THRESHOLDS = [5, 10, 15, 30, 60] as const;
export type IdleThreshold = (typeof IDLE_THRESHOLDS)[number];

export const zTimerSettings = z.object({
  idleDetectionEnabled: z.boolean(),
  idleThresholdMinutes: z.union(IDLE_THRESHOLDS.map((n) => z.literal(n))),
});
export type TimerSettings = z.infer<typeof zTimerSettings>;

export const DEFAULT_TIMER_SETTINGS: TimerSettings = {
  idleDetectionEnabled: true,
  idleThresholdMinutes: 15,
};

const store = createStore('raoly:timer-settings', zTimerSettings, DEFAULT_TIMER_SETTINGS);

/** Every reader updates together, also across tabs. */
export const useTimerSettings = store.use;
export const readTimerSettings = store.read;
export function writeTimerSettings(settings: TimerSettings) {
  store.write(settings);
}
