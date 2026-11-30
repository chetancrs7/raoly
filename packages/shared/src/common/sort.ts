import { z } from 'zod';

export const zSortDir = z.enum(['asc', 'desc']);
export type SortDir = z.infer<typeof zSortDir>;
