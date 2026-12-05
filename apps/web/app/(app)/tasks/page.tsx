import type { Metadata } from 'next';

import { ViewsMenu } from '@/components/saved-views/views-menu';
import { NewTaskButton } from '@/components/tasks/new-task-button';
import { TasksPageQuickAdd } from '@/components/tasks/quick-add-task';
import { TasksFilters } from '@/components/tasks/tasks-filters';
import { OpenTaskCount, TasksView, TasksViewToggle } from '@/components/tasks/tasks-view';

export const metadata: Metadata = { title: 'Tasks' };

/**
 * Every task across all projects (docs/design Tasks.html). Filters live in
 * the URL (?when=&projectId=&priority=&search=), and the Views menu saves
 * and loads named sets of them; list vs board is a per-browser preference.
 */
export default function TasksPage() {
  return (
    <>
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-[1_1_300px]">
          <h1 className="font-display text-[34px] leading-tight font-normal">Tasks</h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            Every task across all projects
            <OpenTaskCount />
          </p>
        </div>
        <ViewsMenu route="tasks" />
        <TasksViewToggle />
        <NewTaskButton />
      </header>
      <TasksFilters />
      <TasksPageQuickAdd />
      <TasksView />
    </>
  );
}
