'use client';

import { useListProjects, useListTasks, useListTimeEntries } from '@pm/api-client';
import type { TimeEntry } from '@pm/shared';
import {
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import type { DateRange } from 'react-day-picker';

import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { NativeSelect } from '@/components/ui/native-select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import { formatDayHeader, formatDuration, localDayKey } from '@/lib/time-format';

import { TimeEntryDialog } from './time-entry-dialog';
import { TimeEntryRow } from './time-entry-row';

const PAGE_SIZE = 50;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-11-30" from the URL → a local Date, or null. */
function parseDay(v: string | null): Date | null {
  if (!v || !DAY.test(v)) return null;
  const d = parseISO(v);
  return isValid(d) ? d : null;
}

/**
 * The filters, from the URL: ?project=&from=YYYY-MM-DD&to=YYYY-MM-DD&billable=true&page=
 * Days are local calendar days. Without from/to the list shows this month.
 */
function useEntryFilters() {
  const sp = useSearchParams();
  const from = parseDay(sp.get('from'));
  const to = parseDay(sp.get('to'));
  const custom = from !== null && to !== null && from <= to;
  const now = new Date();
  const page = Number(sp.get('page'));
  return {
    projectId: sp.get('project') ?? '',
    billableOnly: sp.get('billable') === 'true',
    from: custom ? from : startOfMonth(now),
    to: custom ? to : endOfMonth(now),
    customRange: custom,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Time.html "Entries" card: filters, then entries grouped by day with day totals. */
export function TimeEntries() {
  const f = useEntryFilters();
  const [logOpen, setLogOpen] = useState(false);
  const entries = useListTimeEntries({
    projectId: f.projectId || undefined,
    billableOnly: f.billableOnly || undefined,
    from: startOfDay(f.from).toISOString(),
    to: endOfDay(f.to).toISOString(),
    page: f.page,
    pageSize: PAGE_SIZE,
  });
  const projects = useListProjects({ pageSize: 100 });
  const tasks = useListTasks({ pageSize: 100 });

  const groups = useMemo(() => {
    const byDay = new Map<string, TimeEntry[]>();
    for (const e of entries.data?.items ?? []) {
      const key = localDayKey(e.startedAt);
      byDay.set(key, [...(byDay.get(key) ?? []), e]);
    }
    return [...byDay.entries()]; // the API returns newest first, so days are in order
  }, [entries.data]);

  const projectById = new Map((projects.data?.items ?? []).map((p) => [p.id, p]));
  const taskById = new Map((tasks.data?.items ?? []).map((t) => [t.id, t]));

  return (
    <section className="flex min-w-0 flex-col gap-3.5 rounded-card border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex-1 font-display text-lg font-medium">Entries</h2>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setLogOpen(true);
          }}
        >
          <Plus strokeWidth={1.8} aria-hidden /> Manual entry
        </Button>
      </div>

      <EntryFilters />

      {entries.isPending && <EntriesSkeleton />}
      {entries.isError && !entries.data && (
        <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-sm text-ink-muted">
            Couldn’t load entries. {getErrorMessage(entries.error)}
          </p>
          <Button
            variant="secondary"
            size="sm"
            disabled={entries.isRefetching}
            onClick={() => {
              void entries.refetch();
            }}
          >
            {entries.isRefetching ? 'Retrying…' : 'Try again'}
          </Button>
        </div>
      )}
      {entries.data && groups.length === 0 && (
        <p className="py-8 text-center text-[13px] text-ink-muted">
          {f.projectId || f.billableOnly
            ? 'No entries match these filters.'
            : `Nothing tracked ${f.customRange ? 'in this range' : 'this month'} yet.`}
        </p>
      )}

      {groups.map(([day, items]) => (
        <div key={day} className="flex flex-col">
          <div className="flex justify-between py-2 text-xs text-ink-faint">
            <h3>{formatDayHeader(day)}</h3>
            <span className="tabular-nums">
              {formatDuration(items.reduce((s, e) => s + e.durationMinutes, 0))}
            </span>
          </div>
          <ul className="flex flex-col gap-1.5">
            {items.map((e) => (
              <TimeEntryRow
                key={e.id}
                entry={e}
                project={projectById.get(e.projectId)}
                task={e.taskId ? taskById.get(e.taskId) : undefined}
              />
            ))}
          </ul>
        </div>
      ))}

      {entries.data && entries.data.totalPages > 1 && (
        <Pagination
          page={entries.data.page}
          totalPages={entries.data.totalPages}
          total={entries.data.total}
        />
      )}

      <TimeEntryDialog open={logOpen} onOpenChange={setLogOpen} />
    </section>
  );
}

function EntryFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const f = useEntryFilters();
  const projects = useListProjects({ pageSize: 100 });
  const [rangeOpen, setRangeOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();

  function setParams(update: Record<string, string | null>) {
    const params = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(update)) {
      if (v) params.set(k, v);
      else params.delete(k);
    }
    params.delete('page');
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }
  const setRange = (from: Date, to: Date) => {
    setParams({ from: format(from, 'yyyy-MM-dd'), to: format(to, 'yyyy-MM-dd') });
    setRangeOpen(false);
  };
  const now = new Date();
  const presets = [
    {
      label: 'This week',
      from: startOfWeek(now, { weekStartsOn: 1 }),
      to: endOfWeek(now, { weekStartsOn: 1 }),
    },
    { label: 'Last 7 days', from: subDays(now, 6), to: now },
    { label: 'This month', from: startOfMonth(now), to: endOfMonth(now) },
    { label: 'Last 30 days', from: subDays(now, 29), to: now },
  ];
  const hasFilters = f.projectId !== '' || f.billableOnly || f.customRange;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <NativeSelect
        aria-label="Project"
        value={f.projectId}
        onChange={(e) => {
          setParams({ project: e.target.value || null });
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

      <Popover
        open={rangeOpen}
        onOpenChange={(open) => {
          setRangeOpen(open);
          // Each opening starts a new selection: first click = start, second = end.
          setDraft(undefined);
        }}
      >
        <PopoverTrigger asChild>
          <Button variant="secondary" className="font-normal">
            <CalendarDays strokeWidth={1.6} aria-hidden />
            {format(f.from, 'd MMM')} – {format(f.to, 'd MMM yyyy')}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto gap-2 p-2">
          <div className="flex flex-wrap gap-1.5 px-1 pt-1">
            {presets.map((p) => (
              <Button
                key={p.label}
                variant="ghost"
                size="sm"
                onClick={() => {
                  setRange(p.from, p.to);
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>
          <Calendar
            mode="range"
            selected={draft}
            defaultMonth={f.from}
            numberOfMonths={2}
            onSelect={(r) => {
              setDraft(r);
              if (r?.from && r.to && r.from.getTime() !== r.to.getTime()) setRange(r.from, r.to);
            }}
          />
        </PopoverContent>
      </Popover>

      <label className="flex cursor-pointer items-center gap-2 text-[13px]">
        <input
          type="checkbox"
          className="size-[18px] accent-mint"
          checked={f.billableOnly}
          onChange={(e) => {
            setParams({ billable: e.target.checked ? 'true' : null });
          }}
        />
        Billable only
      </label>

      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            router.replace(pathname, { scroll: false });
          }}
        >
          <X strokeWidth={1.6} aria-hidden /> Clear
        </Button>
      )}
    </div>
  );
}

function Pagination({
  page,
  totalPages,
  total,
}: {
  page: number;
  totalPages: number;
  total: number;
}) {
  const sp = useSearchParams();
  const href = (p: number) => {
    const params = new URLSearchParams(sp.toString());
    if (p <= 1) params.delete('page');
    else params.set('page', String(p));
    const qs = params.toString();
    return qs ? `/time?${qs}` : '/time';
  };
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-4 pt-2">
      <p className="text-xs text-ink-muted">
        Page {page} of {totalPages} · {total} entries
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button variant="secondary" size="icon-sm" asChild>
            <Link href={href(page - 1)} aria-label="Previous page" scroll={false}>
              <ChevronLeft strokeWidth={1.6} aria-hidden />
            </Link>
          </Button>
        ) : (
          <Button variant="secondary" size="icon-sm" disabled aria-label="Previous page">
            <ChevronLeft strokeWidth={1.6} aria-hidden />
          </Button>
        )}
        {page < totalPages ? (
          <Button variant="secondary" size="icon-sm" asChild>
            <Link href={href(page + 1)} aria-label="Next page" scroll={false}>
              <ChevronRight strokeWidth={1.6} aria-hidden />
            </Link>
          </Button>
        ) : (
          <Button variant="secondary" size="icon-sm" disabled aria-label="Next page">
            <ChevronRight strokeWidth={1.6} aria-hidden />
          </Button>
        )}
      </div>
    </nav>
  );
}

function EntriesSkeleton() {
  return (
    <div aria-busy aria-label="Loading entries" className="flex flex-col gap-1.5">
      <Skeleton className="my-2 h-3 w-24" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-14 w-full rounded-[14px]" />
      ))}
    </div>
  );
}

/** "+ Manual entry" for the page header (Time.html). */
export function ManualEntryButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Plus strokeWidth={1.8} aria-hidden /> Manual entry
      </Button>
      <TimeEntryDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
