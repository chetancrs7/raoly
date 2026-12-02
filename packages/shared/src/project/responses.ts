import { z } from 'zod';

import { zId, zIsoDateTime, zPaginated } from '../common';
import { zProjectStatus } from '../enums/project';

export const zProject = z.object({
  id: zId,
  userId: zId,
  name: z.string(),
  description: z.string().nullable(),
  status: zProjectStatus,
  color: z.string().nullable(),
  budgetMinutes: z.number().int().nullable(),
  /** The project's Google Tasks list, once its tasks have been pushed there. */
  googleTaskListId: z.string().nullable(),
  createdAt: zIsoDateTime,
  updatedAt: zIsoDateTime,
  archivedAt: zIsoDateTime.nullable(),
});
export type Project = z.infer<typeof zProject>;

export const zProjectList = zPaginated(zProject);
export type ProjectList = z.infer<typeof zProjectList>;
