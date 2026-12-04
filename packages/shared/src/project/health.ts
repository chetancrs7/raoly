import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';

/**
 * Project health: a 0–100 score from six weighted components, each 0–1.
 * The formula lives in apps/api/src/project-health/health-calculator.ts and
 * the README; the weights are fixed (not user-configurable).
 */

export const HEALTH_COMPONENT_KEYS = [
  'deadlineAdherence',
  'timeBudgetBurn',
  'activityRecency',
  'taskVelocity',
  'overdueRatio',
  'commitFrequency',
] as const;
export type HealthComponentKey = (typeof HEALTH_COMPONENT_KEYS)[number];

/** Base weights (sum 1.0). Commits' weight is shared out when no repo is linked. */
export const HEALTH_WEIGHTS: Record<HealthComponentKey, number> = {
  deadlineAdherence: 0.25,
  timeBudgetBurn: 0.2,
  activityRecency: 0.15,
  taskVelocity: 0.15,
  overdueRatio: 0.15,
  commitFrequency: 0.1,
};

export const HEALTH_LABELS = ['healthy', 'watch', 'at-risk', 'critical'] as const;
export const zHealthLabel = z.enum(HEALTH_LABELS);
export type HealthLabel = z.infer<typeof zHealthLabel>;

/** ≥80 healthy, ≥60 watch, ≥40 at risk, below that critical. */
export function healthLabel(score: number): HealthLabel {
  return score >= 80 ? 'healthy' : score >= 60 ? 'watch' : score >= 40 ? 'at-risk' : 'critical';
}

export const zHealthComponent = z.object({
  key: z.enum(HEALTH_COMPONENT_KEYS),
  label: z.string(),
  /** 0–1. */
  value: z.number().min(0).max(1),
  /** Effective weight, after redistribution (0 for commits without a repo). */
  weight: z.number().min(0).max(1),
  /** value × weight: the components' contributions add up to score / 100. */
  contribution: z.number().min(0).max(1),
  /** "12/15 completed on time" */
  detail: z.string(),
  /** False: no data, so the neutral 0.7 was used. */
  present: z.boolean(),
});
export type HealthComponent = z.infer<typeof zHealthComponent>;

export const zProjectHealth = z.object({
  projectId: zId,
  score: z.number().int().min(0).max(100),
  scoreLabel: zHealthLabel,
  components: z.array(zHealthComponent),
  computedAt: zIsoDateTime,
  /** False for archived and completed projects: their last score is kept, not recomputed. */
  live: z.boolean(),
});
export type ProjectHealth = z.infer<typeof zProjectHealth>;

export const zHealthSnapshot = z.object({
  score: z.number().int().min(0).max(100),
  snapshotAt: zIsoDateTime,
});
export type HealthSnapshot = z.infer<typeof zHealthSnapshot>;

export const zProjectHealthWithHistory = zProjectHealth.extend({
  /** One per day (that day's last snapshot), the last 90 days, oldest first. */
  history: z.array(zHealthSnapshot),
});
export type ProjectHealthWithHistory = z.infer<typeof zProjectHealthWithHistory>;

export const zProjectHealthSummaryItem = z.object({
  projectId: zId,
  projectName: z.string(),
  projectColor: z.string().nullable(),
  score: z.number().int().min(0).max(100),
  scoreLabel: zHealthLabel,
  /** Change since the last snapshot at least 7 days old (0 without one). Positive = better. */
  delta7d: z.number().int(),
  /** The lowest component that has data: what to look at first. */
  weakest: z.string().nullable(),
});
export type ProjectHealthSummaryItem = z.infer<typeof zProjectHealthSummaryItem>;

export const zProjectHealthSummary = z.object({
  /** Active projects, lowest score first. */
  projects: z.array(zProjectHealthSummaryItem),
});
export type ProjectHealthSummary = z.infer<typeof zProjectHealthSummary>;

export const zProjectHealthQuery = z.object({
  recompute: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type ProjectHealthQuery = z.infer<typeof zProjectHealthQuery>;

/** When the nightly snapshot runs (server time). */
export const HEALTH_SNAPSHOT_LABEL = 'nightly at 03:00';
