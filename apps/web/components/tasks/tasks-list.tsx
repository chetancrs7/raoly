'use client';

import { isClosed } from '@/lib/tasks';
import { useTasksDensity } from '@/lib/tasks-density';

import { TaskGroups } from './task-groups';
import {
  StaleDataBanner,
  TasksEmptyState,
  TasksErrorState,
  TasksListSkeleton,
} from './tasks-states';
import { useFilteredTasks, useTaskFilters } from './use-task-filters';

/** List view: the filtered tasks, one card per project, subtasks nested. */
export function TasksList() {
  const filters = useTaskFilters();
  const { tasks, projects, openOnly } = useFilteredTasks(filters);
  const density = useTasksDensity();

  if (tasks.isPending) return <TasksListSkeleton />;
  // Full error panel only when nothing has loaded; otherwise keep the data.
  if (tasks.isError && !tasks.data) {
    return (
      <TasksErrorState
        error={tasks.error}
        retrying={tasks.isRefetching}
        onRetry={() => {
          void tasks.refetch();
        }}
      />
    );
  }

  const items = openOnly ? tasks.data.items.filter((t) => !isClosed(t)) : tasks.data.items;

  if (items.length === 0) {
    if (filters.hasNarrowing) return <TasksEmptyState kind="filtered" />;
    // Nothing at all only when the unfiltered "All" query found no rows.
    if (filters.when === 'all' && tasks.data.total === 0) return <TasksEmptyState kind="none" />;
    return <TasksEmptyState kind="quiet" />;
  }

  return (
    <>
      {tasks.isError && (
        <StaleDataBanner
          retrying={tasks.isRefetching}
          onRetry={() => {
            void tasks.refetch();
          }}
        />
      )}
      <TaskGroups tasks={items} projects={projects.data?.items ?? []} density={density} />
      {tasks.data.total > tasks.data.items.length && (
        <p className="text-center text-xs text-ink-muted">
          Showing the first {tasks.data.items.length} of {tasks.data.total} matching tasks. Narrow
          the filters to see the rest.
        </p>
      )}
    </>
  );
}
