/**
 * True while `pnpm openapi:generate` builds the spec (placeholder-env sets
 * it). Nothing may connect to Redis then: CI generates the spec without a
 * Redis server, and a BullMQ queue or worker would retry forever and keep the
 * process alive. Modules leave their queues, workers and schedulers out when
 * this is set; controllers (all the spec needs) stay.
 */
export const OPENAPI_ONLY = process.env.PM_OPENAPI_ONLY === '1';
