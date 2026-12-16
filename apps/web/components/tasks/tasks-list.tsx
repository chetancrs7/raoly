'use client';

import type { Task } from '@pm/shared';
import { useReducedMotion } from 'motion/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { announce } from '@/lib/a11y/announce';
import { registerListNav } from '@/lib/keyboard/list-nav';
import { isClosed } from '@/lib/tasks';
import { useTasksDensity } from '@/lib/tasks-density';

import { TaskDialog } from './task-dialog';
import { groupTasks, TaskGroups } from './task-groups';
import { useTaskSelectionMode } from './task-selection';
import {
  StaleDataBanner,
  TasksEmptyState,
  TasksErrorState,
  TasksListSkeleton,
} from './tasks-states';
import { useFilteredTasks, useTaskFilters } from './use-task-filters';
import { useToggleTaskDone } from './use-task-mutations';

/**
 * List view: the filtered tasks, one card per project, subtasks nested.
 * J/K move a highlight down the top-level rows (docs/features.md →
 * Keyboard shortcuts); Enter opens, X completes or reopens, E edits, Esc lets go.
 */
export function TasksList() {
  const filters = useTaskFilters();
  const { tasks, projects, openOnly } = useFilteredTasks(filters);
  const density = useTasksDensity();

  const items = useMemo(() => {
    if (!tasks.data) return [];
    return openOnly ? tasks.data.items.filter((t) => !isClosed(t)) : tasks.data.items;
  }, [tasks.data, openOnly]);
  const groups = useMemo(
    () => groupTasks(items, projects.data?.items ?? []),
    [items, projects.data],
  );
  const { activeId, editDialog } = useListKeyboardNav(
    groups.flatMap((g) => g.rows.map((r) => r.task)),
  );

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
      <TaskGroups tasks={items} groups={groups} density={density} activeId={activeId} />
      {editDialog}
      {tasks.data.total > tasks.data.items.length && (
        <p className="text-center text-xs text-ink-muted">
          Showing the first {tasks.data.items.length} of {tasks.data.total} matching tasks. Narrow
          the filters to see the rest.
        </p>
      )}
    </>
  );
}

/**
 * The J/K highlight over `rows` (top-level tasks, in display order), wired
 * to the keyboard shortcuts while the list is mounted. Returns the
 * highlighted id, and E's edit dialog to render. A new filter starts over; a row that leaves the list (X on
 * an open-only view) hands the highlight to the row that took its place.
 */
function useListKeyboardNav(rows: Task[]): { activeId: string | null; editDialog: ReactNode } {
  const router = useRouter();
  const toggleDone = useToggleTaskDone();
  const selection = useTaskSelectionMode();
  const reduceMotion = useReducedMotion();
  const filterKey = useSearchParams().toString();

  const [activeId, setActiveId] = useState<string | null>(null);
  // Kept after closing, so the dialog doesn't turn into "New task" while it
  // animates out.
  const [editing, setEditing] = useState<Task | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const lastIndex = useRef(-1);

  const index = activeId === null ? -1 : rows.findIndex((t) => t.id === activeId);
  if (index !== -1) lastIndex.current = index;
  // Gone from the list: the row now in its place (or the last one).
  const current =
    index !== -1 ? index : activeId === null ? -1 : Math.min(lastIndex.current, rows.length - 1);

  useEffect(() => {
    setActiveId(null);
    lastIndex.current = -1;
  }, [filterKey]);

  // The highlight moves without moving focus, so screen readers are told
  // which task it's on.
  const highlight = useCallback((r: Task[], i: number) => {
    const t = r.at(i);
    if (!t) return;
    setActiveId(t.id);
    announce(
      `${t.title}${t.status === 'done' ? ', done' : ''}, ${String(i + 1)} of ${String(r.length)}`,
    );
  }, []);

  // Handlers read the latest state through a ref, so they register once.
  const state = useRef({ rows, current, activeId, selection });
  state.current = { rows, current, activeId, selection };

  useEffect(
    () =>
      registerListNav({
        next: () => {
          const { rows: r, current: c } = state.current;
          highlight(r, Math.min(c + 1, r.length - 1));
        },
        prev: () => {
          const { rows: r, current: c } = state.current;
          highlight(r, Math.max(c - 1, 0));
        },
        open: () => {
          const t =
            state.current.current < 0 ? undefined : state.current.rows.at(state.current.current);
          if (t) router.push(`/tasks/${t.id}`);
        },
        toggleComplete: () => {
          const t =
            state.current.current < 0 ? undefined : state.current.rows.at(state.current.current);
          if (!t) return;
          setActiveId(t.id);
          void toggleDone(t, t.status !== 'done');
        },
        edit: () => {
          const t =
            state.current.current < 0 ? undefined : state.current.rows.at(state.current.current);
          if (!t) return;
          setEditing(t);
          setEditOpen(true);
        },
        clear: () => {
          const { activeId: id, selection: sel } = state.current;
          if (id !== null) setActiveId(null);
          else if (sel?.active) sel.exit();
        },
      }),
    [router, toggleDone, highlight],
  );

  const shownId = current < 0 ? null : (rows.at(current)?.id ?? null);
  useEffect(() => {
    if (!shownId) return;
    document
      .querySelector(`[data-task-id="${shownId}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [shownId, reduceMotion]);

  const editDialog = (
    <TaskDialog open={editOpen} onOpenChange={setEditOpen} task={editing ?? undefined} />
  );
  return { activeId: shownId, editDialog };
}
