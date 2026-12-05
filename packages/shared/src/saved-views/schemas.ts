import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';

/** Pages a view can belong to. Only /tasks has the UI in v1. */
export const SAVED_VIEW_ROUTES = ['tasks', 'time'] as const;
export const zSavedViewRoute = z.enum(SAVED_VIEW_ROUTES);
export type SavedViewRoute = z.infer<typeof zSavedViewRoute>;

export const SAVED_VIEW_NAME_MAX = 60;

/**
 * A view's URL params, one string per key, like URLSearchParams. Bounded so a
 * view stays a handful of filters. `page` is never kept: a view always opens
 * on the first page.
 */
export const zSavedViewQuery = z
  .record(z.string().min(1).max(40), z.string().max(500))
  .refine((q) => Object.keys(q).length <= 20, { error: 'At most 20 parameters' })
  .transform((q) => Object.fromEntries(Object.entries(q).filter(([k]) => k !== 'page')));
export type SavedViewQuery = Record<string, string>;

const zName = z
  .string()
  .trim()
  .min(1, 'Give the view a name')
  .max(SAVED_VIEW_NAME_MAX, `Keep it under ${String(SAVED_VIEW_NAME_MAX)} characters`);

export const zSavedView = z.object({
  id: zId,
  route: zSavedViewRoute,
  name: z.string(),
  query: z.record(z.string(), z.string()),
  /** Reserved; always null in v1. */
  icon: z.string().nullable(),
  pinned: z.boolean(),
  /** Append-only order within its page. */
  position: z.number().int(),
  createdAt: zIsoDateTime,
  updatedAt: zIsoDateTime,
});
export type SavedView = z.infer<typeof zSavedView>;

/** POST /saved-views. */
export const zCreateSavedViewInput = z.strictObject({
  route: zSavedViewRoute,
  name: zName,
  query: zSavedViewQuery,
  pinned: z.boolean().default(false),
});
export type CreateSavedViewInput = z.infer<typeof zCreateSavedViewInput>;

/** PATCH /saved-views/:id. A view can't move to another page. */
export const zUpdateSavedViewInput = z.strictObject({
  name: zName.optional(),
  query: zSavedViewQuery.optional(),
  pinned: z.boolean().optional(),
  position: z.number().int().nonnegative().optional(),
});
export type UpdateSavedViewInput = z.infer<typeof zUpdateSavedViewInput>;

export const zSavedViewList = z.object({ items: z.array(zSavedView) });
export type SavedViewList = z.infer<typeof zSavedViewList>;

/** GET /saved-views; without `route`, every page's views (the rail's pinned ones). */
export const zSavedViewListQuery = z.object({ route: zSavedViewRoute.optional() });
export type SavedViewListQuery = z.infer<typeof zSavedViewListQuery>;
