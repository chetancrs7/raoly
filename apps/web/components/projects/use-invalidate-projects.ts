'use client';

import { getGetProjectQueryKey, getListProjectsQueryKey } from '@pm/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

/**
 * Refetch everything that shows projects after a mutation. The list key
 * without params is a prefix of every filtered/paginated list query, so the
 * grid and the side panel both refresh. Invalidating (rather than inserting
 * the result into the cache) keeps filtering, sorting and totals right.
 */
export function useInvalidateProjects() {
  const qc = useQueryClient();
  return useCallback(
    (id?: string) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: getListProjectsQueryKey() }),
        id ? qc.invalidateQueries({ queryKey: getGetProjectQueryKey(id) }) : undefined,
      ]),
    [qc],
  );
}
