'use client';

import { useListProjects, useListTasks } from '@pm/api-client';
import type { Project, Task } from '@pm/shared';
import { endOfDay } from 'date-fns';
import { useMemo } from 'react';

import { isClosed } from '@/lib/tasks';

const byDue = (a: Task, b: Task) => (a.dueAt ?? '').localeCompare(b.dueAt ?? '');

/**
 * Open tasks due by the end of today (overdue ones included), soonest first.
 * The API has no "open" status filter, so closed tasks are dropped here. Due
 * today and the Today tiles share this one request (same query key).
 */
export function useDueByToday(now: Date | null) {
  // The API compares strictly (dueAt < dueBefore), so one past the end of today.
  const dueBefore = now ? new Date(endOfDay(now).getTime() + 1).toISOString() : '';
  const query = useListTasks({ dueBefore, pageSize: 100 }, { query: { enabled: now !== null } });
  const tasks = useMemo(
    () => (query.data?.items ?? []).filter((t) => !isClosed(t)).sort(byDue),
    [query.data],
  );
  return { query, tasks };
}

/** Open tasks due after today, soonest first. */
export function useComingUp(now: Date | null) {
  const dueAfter = now ? endOfDay(now).toISOString() : '';
  const query = useListTasks({ dueAfter, pageSize: 100 }, { query: { enabled: now !== null } });
  const tasks = useMemo(
    () => (query.data?.items ?? []).filter((t) => !isClosed(t)).sort(byDue),
    [query.data],
  );
  return { query, tasks };
}

/** Project by id, for the dot and name on task rows. */
export function useProjectLookup(): (id: string) => Project | undefined {
  const projects = useListProjects({ pageSize: 100 });
  return useMemo(() => {
    const byId = new Map((projects.data?.items ?? []).map((p) => [p.id, p]));
    return (id) => byId.get(id);
  }, [projects.data]);
}
