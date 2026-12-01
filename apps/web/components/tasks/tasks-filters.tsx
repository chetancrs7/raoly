'use client';

import { useListProjects } from '@pm/api-client';
import { TASK_PRIORITIES } from '@pm/shared';
import { Search, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { parseWhen, PRIORITY_LABEL, WHEN_FILTERS } from '@/lib/tasks';

/**
 * The Tasks.html pill filter (All · Today · Upcoming · Overdue · Completed)
 * plus search, project and priority, all in the URL
 * (?when=&projectId=&priority=&search=) so a view survives refresh, back and
 * forward, and can be bookmarked.
 */
export function TasksFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const projects = useListProjects({ pageSize: 100 });

  const when = parseWhen(searchParams.get('when'));
  const projectId = searchParams.get('projectId') ?? '';
  const priority = searchParams.get('priority') ?? '';
  const urlSearch = searchParams.get('search') ?? '';
  const [search, setSearch] = useState(urlSearch);

  // Follow the URL when it changes from elsewhere (back/forward, Clear).
  const lastPushed = useRef(urlSearch);
  useEffect(() => {
    if (urlSearch !== lastPushed.current) {
      lastPushed.current = urlSearch;
      setSearch(urlSearch);
    }
  }, [urlSearch]);

  function setParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value === '' || (key === 'when' && value === 'all')) params.delete(key);
    else params.set(key, value);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  // Debounced: the URL (and the request) update 300ms after typing stops.
  useEffect(() => {
    const value = search.trim();
    if (value === urlSearch) return;
    const t = setTimeout(() => {
      lastPushed.current = value;
      setParam('search', value);
    }, 300);
    return () => {
      clearTimeout(t);
    };
  }, [search, urlSearch]);

  const hasFilters = when !== 'all' || projectId !== '' || priority !== '' || urlSearch !== '';

  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl
        aria-label="Which tasks"
        value={when}
        onValueChange={(v) => {
          setParam('when', v);
        }}
        options={WHEN_FILTERS}
        className="max-w-full self-start overflow-x-auto"
      />
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint"
            strokeWidth={1.6}
            aria-hidden
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
            placeholder="Search tasks"
            aria-label="Search tasks"
            maxLength={100}
            className="pl-9"
          />
        </div>
        <NativeSelect
          aria-label="Project"
          value={projectId}
          onChange={(e) => {
            setParam('projectId', e.target.value);
          }}
          className="w-52"
        >
          <option value="">All projects</option>
          {projects.data?.items.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Priority"
          value={priority}
          onChange={(e) => {
            setParam('priority', e.target.value);
          }}
          className="w-40"
        >
          <option value="">Any priority</option>
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </NativeSelect>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              lastPushed.current = '';
              setSearch('');
              router.replace(pathname, { scroll: false });
            }}
          >
            <X strokeWidth={1.6} aria-hidden /> Clear
          </Button>
        )}
      </div>
    </div>
  );
}
