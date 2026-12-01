'use client';

import { useSyncExternalStore } from 'react';
import { z } from 'zod';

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

/**
 * A JSON value in localStorage behind a schema. Snapshots are cached by the
 * raw string, so useSyncExternalStore sees the same object until it changes.
 * When storage is blocked the value lives in memory until the page reloads.
 */
function createStore<T>(key: string, schema: z.ZodType<T>, fallback: T) {
  const event = `${key}:change`;
  let memory: string | null = null;
  let cachedRaw: string | null | undefined;
  let cached = fallback;

  function rawValue(): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memory;
    }
  }

  function read(): T {
    const raw = rawValue();
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = fallback;
      if (raw !== null) {
        try {
          const parsed = schema.safeParse(JSON.parse(raw));
          if (parsed.success) cached = parsed.data;
        } catch {
          // Not JSON (hand-edited): the fallback.
        }
      }
    }
    return cached;
  }

  function write(value: T | null) {
    memory = value === null ? null : JSON.stringify(value);
    try {
      if (memory === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, memory);
    } catch {
      // Not persisted; `memory` keeps it for this page load.
    }
    window.dispatchEvent(new Event(event));
  }

  function subscribe(onChange: () => void) {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) onChange();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(event, onChange);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(event, onChange);
    };
  }

  return {
    read,
    write,
    use: () => useSyncExternalStore(subscribe, read, () => fallback),
  };
}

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
