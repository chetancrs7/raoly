import { z } from 'zod';

/** UUID identifier — used for every primary key and foreign key in the API. */
export const zId = z.uuid();
export type Id = z.infer<typeof zId>;
