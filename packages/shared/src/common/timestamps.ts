import { z } from 'zod';

/**
 * ISO 8601 datetime with explicit offset (accepts both `Z` and `+05:00`).
 * All timestamps in the API are UTC-normalized by the service layer.
 */
export const zIsoDateTime = z.iso.datetime({ offset: true });
export type IsoDateTime = z.infer<typeof zIsoDateTime>;
