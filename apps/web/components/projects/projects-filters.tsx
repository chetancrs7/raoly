'use client';

import { Search, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';

import { parseStatusFilter, STATUS_FILTERS, type StatusFilter } from './status-filter';

/**
 * Search + status, kept in the URL (?search=&status=) so a filtered view
 * survives refresh, back/forward and can be bookmarked or shared.
 */
export function ProjectsFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search') ?? '';
  const status = parseStatusFilter(searchParams.get('status'));
  const [search, setSearch] = useState(urlSearch);

  // The URL is the source of truth: follow it when it changes from outside
  // (back/forward, Clear, a link from the project panel).
  const lastPushed = useRef(urlSearch);
  useEffect(() => {
    if (urlSearch !== lastPushed.current) {
      lastPushed.current = urlSearch;
      setSearch(urlSearch);
    }
  }, [urlSearch]);

  function replaceParams(update: (params: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams.toString());
    update(params);
    params.delete('page'); // a new filter starts at page 1
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  // Debounced: the URL (and the request) update 300ms after typing stops.
  useEffect(() => {
    const value = search.trim();
    if (value === urlSearch) return;
    const t = setTimeout(() => {
      lastPushed.current = value;
      replaceParams((p) => {
        if (value) p.set('search', value);
        else p.delete('search');
      });
    }, 300);
    return () => {
      clearTimeout(t);
    };
  }, [search, urlSearch]);

  const hasFilters = urlSearch !== '' || status !== 'all';

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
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
          placeholder="Search projects"
          aria-label="Search projects"
          maxLength={100}
          className="pl-9"
        />
      </div>
      <SegmentedControl<StatusFilter>
        aria-label="Project status"
        value={status}
        onValueChange={(v) => {
          replaceParams((p) => {
            if (v === 'all') p.delete('status');
            else p.set('status', v);
          });
        }}
        options={STATUS_FILTERS}
      />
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
  );
}
