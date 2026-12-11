'use client';

import { useListTasks } from '@pm/api-client';
import { Columns3, List, Rows3 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { setTasksDensity, type TasksDensity, useTasksDensity } from '@/lib/tasks-density';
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
      {view === 'list' && <DensityMenu />}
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

const DENSITY_OPTIONS: { value: TasksDensity; label: string; hint: string }[] = [
  { value: 'compact', label: 'Compact', hint: 'One line per task' },
  { value: 'comfortable', label: 'Comfortable', hint: 'Notes and tags' },
  { value: 'spacious', label: 'Spacious', hint: 'More room, longer notes' },
];

/** The list's density (per device). Only in list view: the board doesn't change. */
function DensityMenu() {
  const density = useTasksDensity();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Change row density (now ${density})`}>
          <Rows3 strokeWidth={1.6} aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Row density</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={density}
          onValueChange={(v) => {
            setTasksDensity(v as TasksDensity);
          }}
        >
          {DENSITY_OPTIONS.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value}>
              <span className="flex flex-col">
                <span>{o.label}</span>
                <span className="text-xs text-ink-faint">{o.hint}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
