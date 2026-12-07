'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * A set of selected task ids, scoped to the current filters: when
 * `filterKey` changes (the search params, minus any `page`), the selection
 * clears, so nothing stays selected out of sight.
 */
export function useTaskSelection(filterKey: string) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    setSelected(new Set());
  }, [filterKey]);

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const selectAll = useCallback((ids: string[]) => {
    setSelected(new Set(ids));
  }, []);
  const clear = useCallback(() => {
    setSelected(new Set());
  }, []);

  return useMemo(
    () => ({
      selected,
      count: selected.size,
      isSelected: (id: string) => selected.has(id),
      toggle,
      selectAll,
      clear,
    }),
    [selected, toggle, selectAll, clear],
  );
}

export type TaskSelection = ReturnType<typeof useTaskSelection>;
