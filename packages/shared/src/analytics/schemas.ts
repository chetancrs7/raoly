import { z } from 'zod';

import { zId } from '../common';

// ── Commit activity: project × day ───────────────────────────────────────

/** GET /analytics/commits. */
export const zCommitActivityQuery = z.object({
  days: z.coerce.number().int().min(7).max(90).default(30),
});
export type CommitActivityQuery = z.infer<typeof zCommitActivityQuery>;

/**
 * A dense grid: one row per project with at least one commit in the window,
 * one column per day (zeros included). Days are calendar days in the user's
 * time zone, like the project GitHub tab. Empty arrays when GitHub isn't
 * connected or nothing was committed.
 */
export const zCommitActivityResponse = z.object({
  /** "YYYY-MM-DD", oldest first; always `days` long unless empty. */
  days: z.array(z.string()),
  /** Rows, by name. */
  projects: z.array(z.object({ id: zId, name: z.string(), color: z.string().nullable() })),
  /** cells[project][day] = commits that day. */
  cells: z.array(z.array(z.number().int().nonnegative())),
  /** The busiest cell, for scaling. */
  max: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});
export type CommitActivityResponse = z.infer<typeof zCommitActivityResponse>;

// ── When you work: weekday × hour ────────────────────────────────────────

/** GET /analytics/time-heatmap. */
export const zTimeHeatmapQuery = z.object({
  weeks: z.coerce.number().int().min(1).max(26).default(8),
  /** IANA name, e.g. "America/New_York". Unknown or missing → UTC. */
  timezone: z.string().max(64).optional(),
});
export type TimeHeatmapQuery = z.infer<typeof zTimeHeatmapQuery>;

/**
 * Minutes tracked per weekday and hour over the window, in `timezone`. An
 * entry spanning several hours is split across them. Always 7 × 24.
 */
export const zTimeHeatmapResponse = z.object({
  /** grid[day][hour]: day 0 = Monday … 6 = Sunday, hour 0–23 (local). */
  grid: z.array(z.array(z.number().int().nonnegative())),
  max: z.number().int().nonnegative(),
  totalMinutes: z.number().int().nonnegative(),
  weeksCount: z.number().int().positive(),
  /** The zone used: the one asked for, or UTC if it wasn't recognised. */
  timezone: z.string(),
});
export type TimeHeatmapResponse = z.infer<typeof zTimeHeatmapResponse>;
