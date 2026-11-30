import { z } from 'zod';

export const PROJECT_STATUSES = ['active', 'archived', 'completed'] as const;
export const zProjectStatus = z.enum(PROJECT_STATUSES);
export type ProjectStatus = z.infer<typeof zProjectStatus>;
