import { z } from 'zod';

import { zProjectStatus } from '../enums/project';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export const zCreateProjectInput = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
  color: z.string().regex(HEX_COLOR, 'Expected #rrggbb').optional(),
  budgetMinutes: z.number().int().nonnegative().max(1_000_000).optional(),
});
export type CreateProjectInput = z.infer<typeof zCreateProjectInput>;

export const zUpdateProjectInput = zCreateProjectInput.partial().extend({
  status: zProjectStatus.optional(),
});
export type UpdateProjectInput = z.infer<typeof zUpdateProjectInput>;

export const zProjectFilter = z.object({
  status: zProjectStatus.optional(),
  search: z.string().trim().min(1).max(100).optional(),
});
export type ProjectFilter = z.infer<typeof zProjectFilter>;
