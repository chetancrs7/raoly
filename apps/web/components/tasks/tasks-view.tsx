'use client';

import { useListTasks } from '@pm/api-client';
import { Columns3, List } from 'lucide-react';

import { SegmentedControl } from '@/components/ui/segmented-control';
import { setTasksView, useTasksView } from '@/lib/tasks-view';

import { TasksKanban } from './tasks-kanban';
import { TasksList } from './tasks-list';

/** List or kanban, from the shared localStorage-backed preference. */
export function TasksView() {
  return useTasksView() === 'kanban' ? <TasksKanban /> : <TasksList />;
}

const VIEW_OPTIONS = [
  { value: 'list', label: 'List' },
  { value: 'kanban', label: 'Board' },
] as const;

export function TasksViewToggle() {
  const view = useTasksView();
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden className="text-ink-faint">
        {view === 'kanban' ? (
          <Columns3 className="size-4" strokeWidth={1.6} />
        ) : (
          <List className="size-4" strokeWidth={1.6} />
        )}
      </span>
      <SegmentedControl
        aria-label="View"
        value={view}
        onValueChange={setTasksView}
        options={VIEW_OPTIONS}
      />
    </div>
  );
}

/**
 * "N open" for the header (Tasks.html). Open = to do + in progress + blocked;
 * the API counts each status (pageSize 1, only `total` is used).
 */
export function OpenTaskCount() {
  const todo = useListTasks({ status: 'todo', pageSize: 1 });
  const doing = useListTasks({ status: 'in_progress', pageSize: 1 });
  const blocked = useListTasks({ status: 'blocked', pageSize: 1 });
  if (!todo.data || !doing.data || !blocked.data) return null;
  const open = todo.data.total + doing.data.total + blocked.data.total;
  return <> · {open} open</>;
}
