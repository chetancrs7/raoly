'use client';

import { SquareCheck, X } from 'lucide-react';

import { Button } from '@/components/ui/button';

import { useTaskSelectionMode } from './task-selection';

/**
 * The /tasks header's right side. Normally the page's own controls plus
 * Select; in selection mode, Select all (what the view shows), Clear and
 * Cancel instead.
 */
export function TasksHeaderActions({ children }: { children: React.ReactNode }) {
  const ctx = useTaskSelectionMode();
  if (!ctx) return <>{children}</>;
  const { active, start, exit, selection, visibleIds } = ctx;

  if (!active) {
    return (
      <>
        {children}
        <Button variant="outline" onClick={start} aria-pressed={false}>
          <SquareCheck strokeWidth={1.6} aria-hidden />
          Select
        </Button>
      </>
    );
  }

  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selection.selected.has(id));
  return (
    <div role="group" aria-label="Selection" className="flex flex-wrap items-center gap-2">
      <Button
        variant="ghost"
        disabled={visibleIds.length === 0 || allSelected}
        onClick={() => {
          selection.selectAll(visibleIds);
        }}
      >
        Select all ({visibleIds.length})
      </Button>
      {selection.count > 0 && (
        <Button variant="ghost" onClick={selection.clear}>
          Clear ({selection.count})
        </Button>
      )}
      <Button variant="secondary" onClick={exit} aria-pressed>
        <X strokeWidth={1.6} aria-hidden />
        Cancel
      </Button>
    </div>
  );
}
