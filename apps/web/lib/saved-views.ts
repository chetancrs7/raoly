'use client';

import { getListSavedViewsQueryKey, useListProjects, useListSavedViews } from '@pm/api-client';
import type { SavedView, SavedViewRoute } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';

import { parseWhen, PRIORITY_LABEL, WHEN_FILTERS } from '@/lib/tasks';

const ROUTE_PATH: Record<SavedViewRoute, string> = { tasks: '/tasks', time: '/time' };

/**
 * A page's URL params as a view stores them: one string per key, without
 * `page` (a view always opens on the first page) or empty values.
 */
export function extractViewQuery(searchParams: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of searchParams.entries()) {
    if (k === 'page' || v === '') continue;
    out[k] = v;
  }
  return out;
}

export function buildViewHref(route: SavedViewRoute, query: Record<string, string>): string {
  const qs = new URLSearchParams(query).toString();
  return qs ? `${ROUTE_PATH[route]}?${qs}` : ROUTE_PATH[route];
}

/** Same keys and values, in any order (`page` already dropped on both sides). */
export function queriesMatch(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => b[k] === a[k]);
}

/** "UO" for "Urgent open", "R" for "Review": the rail shows views by initials. */
export function viewInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.slice(0, 2).map((w) => Array.from(w)[0] ?? '');
  return letters.join('').toUpperCase() || '•';
}

/** Every saved view (one query shared by the rail and the page menus). */
export function useAllSavedViews() {
  return useListSavedViews(undefined, { query: { staleTime: 60_000 } });
}

/** Refetch every saved-views query after a change. */
export function useInvalidateSavedViews() {
  const qc = useQueryClient();
  return useCallback(
    () => qc.invalidateQueries({ queryKey: [getListSavedViewsQueryKey()[0]] }),
    [qc],
  );
}

/**
 * A page's views and which one is showing: the view whose params match the
 * URL exactly (ignoring `page`). Change a filter and no view is active.
 */
export function useSavedViews(route: SavedViewRoute) {
  const list = useAllSavedViews();
  const pathname = usePathname();
  const sp = useSearchParams();
  const currentQuery = useMemo(() => extractViewQuery(new URLSearchParams(sp.toString())), [sp]);

  const views = useMemo(
    () => (list.data?.items ?? []).filter((v) => v.route === route),
    [list.data, route],
  );
  const onPage = pathname === ROUTE_PATH[route];
  const activeView: SavedView | null = onPage
    ? (views.find((v) => queriesMatch(v.query, currentQuery)) ?? null)
    : null;

  return { list, views, activeView, currentQuery };
}

/**
 * A view's filters in words, e.g. "Overdue · Raoly Web · High priority ·
 * “invoice”". Unknown params are ignored; no filters reads "All tasks".
 */
export function useViewSummary() {
  const projects = useListProjects({ pageSize: 100 });
  const names = useMemo(
    () => new Map((projects.data?.items ?? []).map((p) => [p.id, p.name])),
    [projects.data],
  );
  return useCallback(
    (query: Record<string, string>): string => {
      const parts: string[] = [];
      const when = parseWhen(query.when);
      if (when !== 'all') parts.push(WHEN_FILTERS.find((f) => f.value === when)?.label ?? when);
      if (query.projectId) parts.push(names.get(query.projectId) ?? 'A project');
      if (query.priority && query.priority in PRIORITY_LABEL) {
        parts.push(`${PRIORITY_LABEL[query.priority as keyof typeof PRIORITY_LABEL]} priority`);
      }
      if (query.search) parts.push(`“${query.search}”`);
      return parts.length > 0 ? parts.join(' · ') : 'All tasks';
    },
    [names],
  );
}
