import { and, eq, lt, or, type SQL } from '@pm/db';

type Column = Parameters<typeof lt>[0];

/** A decoded timeline cursor: the last item shown. */
export interface TimelineCursor {
  createdAt: Date;
  id: string;
}

export function encodeCursor(item: { createdAt: string; id: string }): string {
  return `${item.createdAt}_${item.id}`;
}

/** Input is already shape-checked by zTimelineCursor. */
export function decodeCursor(cursor: string | undefined): TimelineCursor | null {
  if (!cursor) return null;
  const at = cursor.lastIndexOf('_');
  return { createdAt: new Date(cursor.slice(0, at)), id: cursor.slice(at + 1) };
}

/** Rows strictly after the cursor in (createdAt desc, id desc) order. */
export function olderThan(
  createdAt: Column,
  id: Column,
  cursor: TimelineCursor | null,
): SQL | undefined {
  if (!cursor) return undefined;
  return or(
    lt(createdAt, cursor.createdAt),
    and(eq(createdAt, cursor.createdAt), lt(id, cursor.id)),
  );
}

/** Newest first; the id breaks ties, the same way in SQL and here. */
export function newestFirst(
  a: { createdAt: string; id: string },
  b: { createdAt: string; id: string },
) {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}
