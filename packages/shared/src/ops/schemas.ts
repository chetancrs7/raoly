import { z } from 'zod';

import { zAiStatus } from '../ai/schemas';
import { zIsoDateTime } from '../common';

/** One dependency probe: did it answer, how fast, and why not. */
export const zHealthCheck = z.object({
  ok: z.boolean(),
  latencyMs: z.number().int().nonnegative(),
  /** Why the probe failed ("timeout", the driver's message); null when ok. */
  error: z.string().nullable(),
});
export type HealthCheck = z.infer<typeof zHealthCheck>;

/**
 * GET /health/deep: Postgres and Redis probed, for external monitors.
 * ok = both answer, degraded = one does, down = neither.
 */
export const zHealthDeep = z.object({
  status: z.enum(['ok', 'degraded', 'down']),
  checks: z.object({
    database: zHealthCheck,
    redis: zHealthCheck,
  }),
  /** The deployed commit (APP_VERSION, set by deploy.sh), or "dev". */
  version: z.string(),
  uptimeSeconds: z.number().int().nonnegative(),
});
export type HealthDeep = z.infer<typeof zHealthDeep>;

/** A background queue's latest finished runs, read from BullMQ's own history. */
export const zJobStatus = z.object({
  /** The BullMQ queue name, e.g. "google-tasks-sync". */
  name: z.string(),
  /** What it does, for people: "Google Tasks sync". */
  label: z.string(),
  lastSuccess: z
    .object({
      at: zIsoDateTime,
      jobName: z.string(),
    })
    .nullable(),
  lastFailure: z
    .object({
      at: zIsoDateTime,
      jobName: z.string(),
      /** BullMQ's failedReason, at most 200 characters. */
      error: z.string(),
    })
    .nullable(),
});
export type JobStatus = z.infer<typeof zJobStatus>;

export const zIntegrationStatus = z.object({
  google: z.object({
    connected: z.boolean(),
    email: z.string().nullable(),
    scopes: z.array(z.string()),
  }),
  github: z.object({
    connected: z.boolean(),
    username: z.string().nullable(),
    scopes: z.array(z.string()),
  }),
});
export type IntegrationStatus = z.infer<typeof zIntegrationStatus>;

/** GET /status: everything Settings → System status shows. */
export const zSystemStatus = z.object({
  health: zHealthDeep,
  jobs: z.array(zJobStatus),
  integrations: zIntegrationStatus,
  ai: zAiStatus,
  app: z.object({
    version: z.string(),
    nodeVersion: z.string(),
    uptimeSeconds: z.number().int().nonnegative(),
  }),
});
export type SystemStatus = z.infer<typeof zSystemStatus>;
