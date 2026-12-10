/**
 * What you last opened from the command palette, on this device only
 * (localStorage): a per-device "right now" list, not history. 8 items, each
 * forgotten after 7 days.
 */
const KEY = 'command-palette:recent';
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ITEMS = 8;

export type RecentKind = 'task' | 'project' | 'chat';

export interface RecentItem {
  kind: RecentKind;
  id: string;
  label: string;
  href: string;
  /** When it was opened (Date.now()). */
  at: number;
}

const KINDS: readonly string[] = ['task', 'project', 'chat'];

function isRecentItem(v: unknown): v is RecentItem {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.kind === 'string' &&
    KINDS.includes(r.kind) &&
    typeof r.id === 'string' &&
    typeof r.label === 'string' &&
    typeof r.href === 'string' &&
    r.href.startsWith('/') &&
    typeof r.at === 'number'
  );
}

/** Newest first, expired and malformed entries dropped. */
export function readRecent(): RecentItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - TTL_MS;
    return parsed
      .filter(isRecentItem)
      .filter((r) => r.at > cutoff)
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX_ITEMS);
  } catch {
    return [];
  }
}

/** Puts `item` first (once), keeps 8, and returns the new list. */
export function pushRecent(item: Omit<RecentItem, 'at'>): RecentItem[] {
  if (typeof window === 'undefined') return [];
  const rest = readRecent().filter((r) => !(r.kind === item.kind && r.id === item.id));
  const next = [{ ...item, at: Date.now() }, ...rest].slice(0, MAX_ITEMS);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the list still shows for this session.
  }
  return next;
}
