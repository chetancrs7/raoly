import { z } from 'zod';

import { zId, zIsoDateTime, zPaginated } from '../common';
import { zTimeEntrySource } from '../enums/time-entry';

export const zTimeEntry = z.object({
  id: zId,
  userId: zId,
  projectId: zId,
  taskId: zId.nullable(),
  description: z.string().nullable(),
  startedAt: zIsoDateTime,
  endedAt: zIsoDateTime.nullable(),
  durationMinutes: z.number().int().positive(),
  isBillable: z.boolean(),
  isPomodoro: z.boolean(),
  source: zTimeEntrySource,
  createdAt: zIsoDateTime,
  updatedAt: zIsoDateTime,
});
export type TimeEntry = z.infer<typeof zTimeEntry>;

export const zTimeEntryList = zPaginated(zTimeEntry);
export type TimeEntryList = z.infer<typeof zTimeEntryList>;
