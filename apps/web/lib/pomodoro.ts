'use client';

import { z } from 'zod';

import { createStore } from './local-store';

/**
 * Pomodoro state that lives in the browser. The *focus* phase is the server
 * timer (`mode: 'pomodoro'`): reload the page and GET /timers/current brings
 * it back, so it is never stored here. Only what the server doesn't know is:
 *  - the break, which has no server side at all;
 *  - the work/break lengths (settings);
 *  - the plan of the pomodoro now running (its lengths, fixed at start, so
 *    changing settings mid-session only affects the next one).
 * Every reader subscribes to one store per key, so the focus screen, the
 * watcher and other tabs (through the `storage` event) stay in step.
 */

export const zPomodoroSettings = z.object({
  workMinutes: z.number().int().min(1).max(120),
  breakMinutes: z.number().int().min(1).max(60),
});
export type PomodoroSettings = z.infer<typeof zPomodoroSettings>;
export const DEFAULT_SETTINGS: PomodoroSettings = { workMinutes: 25, breakMinutes: 5 };

export const zPomodoroPhase = z.discriminatedUnion('phase', [
  z.object({ phase: z.literal('idle') }),
  z.object({
    phase: z.literal('break'),
    startedAt: z.iso.datetime(),
    durationMinutes: z.number().int().positive(),
  }),
]);
export type PomodoroPhase = z.infer<typeof zPomodoroPhase>;
const IDLE: PomodoroPhase = { phase: 'idle' };

/** The lengths a running pomodoro was started with, keyed by its startedAt. */
export const zPomodoroPlan = zPomodoroSettings.extend({ startedAt: z.string() });
export type PomodoroPlan = z.infer<typeof zPomodoroPlan>;

const settingsStore = createStore('raoly:pomodoro-settings', zPomodoroSettings, DEFAULT_SETTINGS);
const phaseStore = createStore('raoly:pomodoro-phase', zPomodoroPhase, IDLE);
const planStore = createStore<PomodoroPlan | null>(
  'raoly:pomodoro-plan',
  zPomodoroPlan.nullable(),
  null,
);

export const usePomodoroSettings = settingsStore.use;
export const readSettings = settingsStore.read;
export const writeSettings = (s: PomodoroSettings) => {
  settingsStore.write(s);
};

export const usePomodoroPhase = phaseStore.use;
export const readPhase = phaseStore.read;
export function startBreak(durationMinutes: number, startedAt = new Date()) {
  phaseStore.write({ phase: 'break', startedAt: startedAt.toISOString(), durationMinutes });
}
export function endBreak() {
  phaseStore.write(null);
}

export const usePomodoroPlanStore = planStore.use;
/** Remember the lengths of the pomodoro that just started. */
export function writePlan(startedAt: string, settings: PomodoroSettings) {
  planStore.write({ startedAt, ...settings });
}
export function clearPlan() {
  planStore.write(null);
}

/**
 * The lengths of the pomodoro started at `startedAt`: what it was started
 * with in this browser, or the current settings (started on another device).
 */
export function planFor(
  startedAt: string | null,
  plan: PomodoroPlan | null,
  settings: PomodoroSettings,
): PomodoroSettings {
  return plan && plan.startedAt === startedAt
    ? { workMinutes: plan.workMinutes, breakMinutes: plan.breakMinutes }
    : settings;
}

/** Seconds left in a break (0 once it's over, or when not on a break). */
export function breakSecondsRemaining(p: PomodoroPhase, now = Date.now()): number {
  if (p.phase !== 'break') return 0;
  const ends = new Date(p.startedAt).getTime() + p.durationMinutes * 60_000;
  return Math.max(0, Math.ceil((ends - now) / 1000));
}
