'use client';

import type { Task } from '@pm/shared';
import { Check } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

import { isClosed } from '@/lib/tasks';
import { useTasksView } from '@/lib/tasks-view';
import { type TaskSelection, useTaskSelection } from '@/lib/use-task-selection';
import { cn } from '@/lib/utils';

import { BulkActionBar } from './bulk-action-bar';
import { useFilteredTasks, useTaskFilters } from './use-task-filters';

interface SelectionContext {
  /** Selection mode is on: rows and cards show a checkbox. */
  active: boolean;
  start: () => void;
  /** Leave selection mode and forget the selection. */
  exit: () => void;
  selection: TaskSelection;
  /** The tasks the current view shows, for "Select all". */
  visibleIds: string[];
}

const Context = createContext<SelectionContext | null>(null);

/**
 * Selection mode for /tasks: the header's Select button, the checkboxes on
 * rows and cards, and the bulk action bar once something is selected.
 * Outside this provider (project pages, task pages) rows have no checkbox.
 */
export function TaskSelectionProvider({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState(false);
  const sp = useSearchParams();
  const filterKey = useMemo(() => {
    const p = new URLSearchParams(sp.toString());
    p.delete('page');
    return p.toString();
  }, [sp]);
  const selection = useTaskSelection(filterKey);
  const visibleIds = useVisibleTaskIds();
  const { clear } = selection;

  const start = useCallback(() => {
    setActive(true);
  }, []);
  const exit = useCallback(() => {
    setActive(false);
    clear();
  }, [clear]);

  const value = useMemo(
    () => ({ active, start, exit, selection, visibleIds }),
    [active, start, exit, selection, visibleIds],
  );

  return (
    <Context.Provider value={value}>
      {children}
      <BulkActionBar
        selectedIds={active ? [...selection.selected] : []}
        onDone={exit}
        onCleared={clear}
      />
    </Context.Provider>
  );
}

/** The selection on /tasks, or null elsewhere. */
export function useTaskSelectionMode(): SelectionContext | null {
  return useContext(Context);
}

/** The ids a "Select all" picks: what the list or board currently shows. */
function useVisibleTaskIds(): string[] {
  const filters = useTaskFilters();
  const { tasks, openOnly } = useFilteredTasks(filters);
  const view = useTasksView();
  const items = tasks.data?.items;
  return useMemo(() => {
    if (!items) return [];
    const shown: Task[] =
      view === 'kanban'
        ? // The board shows top-level tasks and has no cancelled column.
          items.filter((t) => t.parentTaskId === null && t.status !== 'cancelled')
        : openOnly
          ? items.filter((t) => !isClosed(t))
          : items;
    return shown.map((t) => t.id);
  }, [items, view, openOnly]);
}

/**
 * A square checkbox for picking a task in selection mode, unlike the round
 * "done" checkbox beside it. Renders nothing outside selection mode.
 */
export function TaskSelectCheckbox({ task, className }: { task: Task; className?: string }) {
  const ctx = useTaskSelectionMode();
  if (!ctx?.active) return null;
  const checked = ctx.selection.isSelected(task.id);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={`Select “${task.title}”`}
      onClick={() => {
        ctx.selection.toggle(task.id);
      }}
      // Keep a click on a board card from starting a drag.
      onPointerDown={(e) => {
        e.stopPropagation();
      }}
      className={cn(
        // A 44px hit area around the visible box.
        'relative flex size-[18px] shrink-0 items-center justify-center rounded-[5px] outline-none',
        'before:absolute before:-inset-3 before:content-[""]',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
        checked
          ? 'bg-lilac text-canvas'
          : 'border-2 border-[#6A6964] transition-colors duration-160 ease-raoly hover:border-lilac',
        className,
      )}
    >
      {checked && <Check aria-hidden strokeWidth={3} className="size-3" />}
    </button>
  );
}

/** Whether this task is selected (rows and cards tint themselves). */
export function useIsTaskSelected(id: string): boolean {
  const ctx = useTaskSelectionMode();
  return Boolean(ctx?.active && ctx.selection.isSelected(id));
}
