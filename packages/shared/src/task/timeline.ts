import { z } from 'zod';

import { zId, zIsoDateTime } from '../common';
import { zTaskActivity } from './activity';
import { zTaskComment } from './comments';

export const zTimelineComment = z.object({
  kind: z.literal('comment'),
  id: zId,
  createdAt: zIsoDateTime,
  comment: zTaskComment,
});

export const zTimelineActivity = z.object({
  kind: z.literal('activity'),
  id: zId,
  createdAt: zIsoDateTime,
  activity: zTaskActivity,
});

export const zTimelineItem = z.discriminatedUnion('kind', [zTimelineComment, zTimelineActivity]);
export type TimelineItem = z.infer<typeof zTimelineItem>;

/**
 * Where the next page starts: the last item's time and id ("<ISO>_<uuid>").
 * The id breaks ties between items created in the same millisecond.
 */
export const zTimelineCursor = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    'Use the nextCursor of the previous page',
  );

export const zTaskTimelineQuery = z.object({
  /** A previous page's `nextCursor`: items strictly older than it. */
  before: zTimelineCursor.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type TaskTimelineQuery = z.infer<typeof zTaskTimelineQuery>;

export const zTaskTimeline = z.object({
  /** Comments and activity together, newest first. */
  items: z.array(zTimelineItem),
  /** Null on the last page. */
  nextCursor: zTimelineCursor.nullable(),
});
export type TaskTimeline = z.infer<typeof zTaskTimeline>;
