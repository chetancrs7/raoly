import { PROJECT_STATUSES, type ProjectStatus } from '@pm/shared';

/** `all` = no status param: the API then returns everything except archived. */
export type StatusFilter = 'all' | ProjectStatus;

export const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
] as const satisfies readonly { value: StatusFilter; label: string }[];

/** Unknown or missing values fall back to `all` instead of a 400 from the API. */
export function parseStatusFilter(value: string | null | undefined): StatusFilter {
  return (PROJECT_STATUSES as readonly string[]).includes(value ?? '')
    ? (value as ProjectStatus)
    : 'all';
}
