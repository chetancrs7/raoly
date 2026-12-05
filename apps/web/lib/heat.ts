/**
 * The design's heatmap scales (Main.html, GitHub.html) as CSS variables from
 * globals.css: index 0 = nothing, 3 = busiest. Every heatmap uses these, so
 * they stay one palette.
 */
export const LILAC_LEVELS = [
  'var(--heat-lilac-0)',
  'var(--heat-lilac-1)',
  'var(--heat-lilac-2)',
  'var(--heat-lilac-3)',
] as const;
export const GREEN_LEVELS = [
  'var(--heat-green-0)',
  'var(--heat-green-1)',
  'var(--heat-green-2)',
  'var(--heat-green-3)',
] as const;

export type HeatLevel = 0 | 1 | 2 | 3;

/** 0 for none, then thirds of the busiest cell. */
export function level(count: number, max: number): HeatLevel {
  if (count <= 0 || max <= 0) return 0;
  const r = count / max;
  return r <= 1 / 3 ? 1 : r <= 2 / 3 ? 2 : 3;
}
