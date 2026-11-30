import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';
import { zTimeEntrySource } from '../enums/time-entry';

const MAX_ENTRY_MINUTES = 24 * 60;

// Fields every create mode shares.
const entryBase = {
  projectId: zId,
  taskId: zId.optional(),
  description: z.string().trim().max(2000).optional(),
  startedAt: zIsoDateTime,
  isBillable: z.boolean().default(true),
};

/**
 * Discriminated by `mode`:
 *  - `manual`: retroactive entry. `durationMinutes` is provided directly.
 *  - `timer`:  active-timer entry. `endedAt` is provided; service computes duration.
 *  - `pomodoro`: same shape as timer but forces `isPomodoro: true` on the server.
 *
 * Prevents invalid states (e.g. manual entry with endedAt but no duration)
 * by construction.
 */
export const zCreateTimeEntryInput = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('manual'),
    ...entryBase,
    durationMinutes: z.number().int().positive().max(MAX_ENTRY_MINUTES),
  }),
  z.object({
    mode: z.literal('timer'),
    ...entryBase,
    endedAt: zIsoDateTime,
  }),
  z.object({
    mode: z.literal('pomodoro'),
    ...entryBase,
    endedAt: zIsoDateTime,
  }),
]);
export type CreateTimeEntryInput = z.infer<typeof zCreateTimeEntryInput>;

export const zUpdateTimeEntryInput = z.object({
  description: z.string().trim().max(2000).nullable().optional(),
  isBillable: z.boolean().optional(),
  startedAt: zIsoDateTime.optional(),
  endedAt: zIsoDateTime.optional(),
  durationMinutes: z.number().int().positive().max(MAX_ENTRY_MINUTES).optional(),
});
export type UpdateTimeEntryInput = z.infer<typeof zUpdateTimeEntryInput>;

export const zTimeEntryFilter = z.object({
  projectId: zId.optional(),
  taskId: zId.optional(),
  from: zIsoDateTime.optional(),
  to: zIsoDateTime.optional(),
  source: zTimeEntrySource.optional(),
  // Query string: stringbool maps "false" to false (z.coerce.boolean would not).
  billableOnly: z.stringbool().optional(),
});
export type TimeEntryFilter = z.infer<typeof zTimeEntryFilter>;
