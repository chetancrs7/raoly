'use client';

import { useListProjects, useListTasks } from '@pm/api-client';
import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';

import { isTaskPriority, parseWhen, type TaskFilters, toListParams } from '@/lib/tasks';

/** The /tasks filters, read from the URL. */
export function useTaskFilters(): TaskFilters & { hasNarrowing: boolean } {
  const sp = useSearchParams();
  const priority = sp.get('priority');
  const search = sp.get('search')?.trim().slice(0, 100);
  const filters: TaskFilters = {
    when: parseWhen(sp.get('when')),
    projectId: sp.get('projectId') ?? undefined,
    priority: isTaskPriority(priority) ? priority : undefined,
    search: search || undefined,
  };
  return {
    ...filters,
    // Filters beyond the pills, i.e. ones Clear would remove.
    hasNarrowing: Boolean(filters.projectId ?? filters.priority ?? filters.search),
  };
}

/**
 * Tasks for the current filters plus the projects to group and label them.
 * The date bounds are computed once per filter change from the browser clock.
 */
export function useFilteredTasks(filters: TaskFilters) {
  const { when, projectId, priority, search } = filters;
  const { params, openOnly } = useMemo(
    () => toListParams({ when, projectId, priority, search }),
    [when, projectId, priority, search],
  );
  const tasks = useListTasks(params);
  const projects = useListProjects({ pageSize: 100 });
  return { tasks, projects, openOnly };
}
