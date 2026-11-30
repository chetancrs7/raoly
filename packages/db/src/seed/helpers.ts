import { faker } from '@faker-js/faker';

// Deterministic seed — every run produces identical data. Makes debugging
// across machines trivial and lets verification steps assert exact values.
export function initFaker() {
  faker.seed(42);
}

// Fixed "now" anchor so the seed produces the same dates regardless of when
// it's run. Set to a fixed UTC date; all offsets derive from it.
export const SEED_ANCHOR = new Date('2026-11-01T09:00:00.000Z');

export function daysAgo(n: number, hour = 9, minute = 0): Date {
  const d = new Date(SEED_ANCHOR);
  d.setUTCDate(d.getUTCDate() - n);
  d.setUTCHours(hour, minute, 0, 0);
  return d;
}

export function daysFromNow(n: number, hour = 17, minute = 0): Date {
  const d = new Date(SEED_ANCHOR);
  d.setUTCDate(d.getUTCDate() + n);
  d.setUTCHours(hour, minute, 0, 0);
  return d;
}

export function hoursLater(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * 60 * 60 * 1000);
}

export function minutesLater(base: Date, minutes: number): Date {
  return new Date(base.getTime() + minutes * 60 * 1000);
}

// Random pickers go through faker (never Math.random) so they follow
// faker.seed(42) and stay deterministic.
export function pick<T>(arr: readonly T[]): T {
  return faker.helpers.arrayElement(arr);
}

export function pickN<T>(arr: readonly T[], n: number): T[] {
  return faker.helpers.arrayElements(arr, Math.min(n, arr.length));
}
