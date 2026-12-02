'use client';

import { useListCalendarEvents } from '@pm/api-client';
import { addMonths, addWeeks, format, formatDistanceToNow, parseISO } from 'date-fns';
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import {
  type CalendarViewMode,
  dayKey,
  parseDayParam,
  queryRange,
  visibleDays,
} from '@/lib/calendar';
import { useNow } from '@/lib/use-now';

import { MonthView } from './month-view';
import {
  type CalendarAccess,
  useCalendarAccess,
  useCalendarStatus,
  useCalendarSyncNow,
} from './use-calendar';
import { WeekView } from './week-view';

/**
 * docs/design Views.html: the header (Google Calendar connected, view
 * switch), then the calendar card (range, legend, ‹ Today ›) with the week
 * or month. URL: ?view=week|month&date=YYYY-MM-DD. The grid always renders,
 * empty or not; anything missing is a note above it.
 */
export function CalendarPage() {
  // Days, "today" and the now line depend on the browser's clock and zone:
  // render after mount, never on the server.
  const now = useNow();
  if (!now) return <Skeleton className="h-[560px] w-full rounded-card" />;
  return <CalendarScreen today={now} />;
}

function CalendarScreen({ today }: { today: Date }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const view: CalendarViewMode = sp.get('view') === 'month' ? 'month' : 'week';
  const anchor = parseDayParam(sp.get('date'), today);
  const days = visibleDays(view, anchor);
  const range = queryRange(days);

  const access = useCalendarAccess();
  const { status, firstSync } = useCalendarStatus(access);
  const events = useListCalendarEvents(range, { query: { enabled: access === 'ready' } });

  function go(update: { view?: CalendarViewMode; date?: Date | null }) {
    const params = new URLSearchParams(sp.toString());
    if (update.view) {
      if (update.view === 'week') params.delete('view');
      else params.set('view', update.view);
    }
    if (update.date !== undefined) {
      if (update.date === null) params.delete('date');
      else params.set('date', dayKey(update.date));
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }
  const step = (n: number) => {
    go({ date: view === 'week' ? addWeeks(anchor, n) : addMonths(anchor, n) });
  };

  const first = days[0] ?? anchor;
  const last = days.at(-1) ?? anchor;
  const title =
    view === 'week'
      ? `Calendar view · ${format(first, first.getMonth() === last.getMonth() ? 'd' : 'd MMM')} – ${format(last, 'd MMM')}`
      : `Calendar view · ${format(anchor, 'MMMM yyyy')}`;

  const outsideWindow =
    status.data?.from && status.data.to
      ? first < parseISO(status.data.from) || last > parseISO(status.data.to)
      : false;

  return (
    <>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-[1_1_300px] font-display text-[34px] leading-tight font-normal">
          Calendar
        </h1>
        <ConnectionMark access={access} lastSyncedAt={status.data?.lastSyncedAt ?? null} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary">
              {view === 'week' ? 'Week' : 'Month'}
              <ChevronDown strokeWidth={1.6} aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup
              value={view}
              onValueChange={(v) => {
                go({ view: v === 'month' ? 'month' : 'week' });
              }}
            >
              <DropdownMenuRadioItem value="week">Week</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="month">Month</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <section
        aria-labelledby="calendar-range"
        className="flex min-w-0 flex-col gap-3.5 rounded-card border border-border bg-surface p-5"
      >
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="calendar-range" className="flex-1 font-display text-xl font-medium">
            {title}
          </h2>
          <span className="flex items-center gap-1.5 text-xs text-ink-muted">
            <span
              aria-hidden
              className="size-2.5 rounded-[3px] border border-[#2A3A55] bg-[#1C2433]"
            />
            Google Calendar
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label={view === 'week' ? 'Previous week' : 'Previous month'}
              onClick={() => {
                step(-1);
              }}
            >
              <ChevronLeft strokeWidth={1.6} aria-hidden />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                go({ date: null });
              }}
            >
              Today
            </Button>
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label={view === 'week' ? 'Next week' : 'Next month'}
              onClick={() => {
                step(1);
              }}
            >
              <ChevronRight strokeWidth={1.6} aria-hidden />
            </Button>
          </div>
        </div>

        <Notice
          access={access}
          firstSync={firstSync}
          error={events.isError && !events.data ? getErrorMessage(events.error) : null}
          onRetry={() => void events.refetch()}
          outsideWindow={outsideWindow}
          window={status.data}
        />

        {access === 'ready' && events.isPending ? (
          <Skeleton className="h-[480px] w-full rounded-[14px]" />
        ) : view === 'week' ? (
          <WeekView days={days} events={events.data ?? []} />
        ) : (
          <MonthView days={days} month={anchor} events={events.data ?? []} />
        )}
      </section>
    </>
  );
}

/** Views.html "● Google Calendar connected", with when it last synced and Sync now. */
function ConnectionMark({
  access,
  lastSyncedAt,
}: {
  access: CalendarAccess;
  lastSyncedAt: string | null;
}) {
  const sync = useCalendarSyncNow();
  if (access === 'loading') return null;
  if (access !== 'ready') {
    return (
      <Link
        href="/settings/integrations"
        className="text-xs text-ink-muted underline-offset-4 hover:text-ink hover:underline"
      >
        {access === 'not_connected' ? 'Connect Google Calendar' : 'Allow Calendar access'}
      </Link>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 text-xs text-mint">
      <span aria-hidden className="size-2 rounded-full bg-mint" />
      Google Calendar connected
      {lastSyncedAt && (
        <span className="text-ink-faint">
          · synced {formatDistanceToNow(parseISO(lastSyncedAt), { addSuffix: true })}
        </span>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Sync calendar now"
        disabled={sync.pending}
        onClick={() => void sync.run()}
      >
        {sync.pending ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <RefreshCw strokeWidth={1.6} aria-hidden />
        )}
      </Button>
    </span>
  );
}

function Notice({
  access,
  firstSync,
  error,
  onRetry,
  outsideWindow,
  window,
}: {
  access: CalendarAccess;
  firstSync: boolean;
  error: string | null;
  onRetry: () => void;
  outsideWindow: boolean;
  window: { from: string | null; to: string | null } | undefined;
}) {
  const box =
    'flex flex-wrap items-center gap-3 rounded-[14px] bg-raised px-4 py-3 text-[13px] text-ink-soft';
  if (access === 'not_connected' || access === 'not_granted') {
    return (
      <p className={box}>
        <span className="flex-1">
          {access === 'not_connected'
            ? 'Connect Google to see your Google Calendar here.'
            : 'Google is connected without Calendar access. Reconnect and allow Calendar.'}
        </span>
        <Button variant="secondary" size="sm" asChild>
          <Link href="/settings/integrations">Integrations</Link>
        </Button>
      </p>
    );
  }
  if (firstSync) {
    return (
      <p className={box}>
        <Loader2 className="size-4 animate-spin" aria-hidden /> Bringing in your Google Calendar…
      </p>
    );
  }
  if (error) {
    return (
      <p role="alert" className={box}>
        <span className="flex-1">Couldn’t load events. {error}</span>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </p>
    );
  }
  if (outsideWindow && window?.from && window.to) {
    return (
      <p className={box}>
        Events are synced from {format(parseISO(window.from), 'd MMM')} to{' '}
        {format(parseISO(window.to), 'd MMM yyyy')}; anything outside isn’t shown.
      </p>
    );
  }
  return null;
}
