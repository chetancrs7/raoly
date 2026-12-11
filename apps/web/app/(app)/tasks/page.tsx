/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 Tasks
 *     h2 one per project group (list view) or status column (board)
 */

import type { Metadata } from 'next';

import { ViewsMenu } from '@/components/saved-views/views-menu';
import { NewTaskButton } from '@/components/tasks/new-task-button';
import { TasksPageQuickAdd } from '@/components/tasks/quick-add-task';
import { TasksHeaderActions } from '@/components/tasks/selection-toggle';
import { TaskSelectionProvider } from '@/components/tasks/task-selection';
import { TasksFilters } from '@/components/tasks/tasks-filters';
import { OpenTaskCount, TasksView, TasksViewToggle } from '@/components/tasks/tasks-view';

export const metadata: Metadata = { title: 'Tasks' };

/**
 * Every task across all projects (docs/design Tasks.html). Filters live in
 * the URL (?when=&projectId=&priority=&search=), and the Views menu saves
 * and loads named sets of them; list vs board is a per-browser preference.
 * Select turns on checkboxes for bulk actions (complete, move, tag, …).
 */
export default function TasksPage() {
  return (
    <TaskSelectionProvider>
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-[1_1_300px]">
          <h1 className="font-display text-[34px] leading-tight font-normal">Tasks</h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Every task across all projects
            <OpenTaskCount />
          </p>
        </div>
        <TasksHeaderActions>
          <ViewsMenu route="tasks" />
          <TasksViewToggle />
          <NewTaskButton />
        </TasksHeaderActions>
      </header>
      <TasksFilters />
      <TasksPageQuickAdd />
      <TasksView />
    </TaskSelectionProvider>
  );
}
