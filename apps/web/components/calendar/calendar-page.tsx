'use client';

import { useListCalendarEvents } from '@pm/api-client';
import type { UserCalendar } from '@pm/shared';
import { addMonths, addWeeks, format, formatDistanceToNow, parseISO, startOfWeek } from 'date-fns';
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
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import {
  type CalendarViewMode,
  dayKey,
  parseDayParam,
  queryRange,
  visibleDays,
  WEEK_STARTS_ON,
} from '@/lib/calendar';
import { useNow } from '@/lib/use-now';

import { ListView } from './list-view';
import { useMiniCalendarMonth } from './mini-calendar';
import { MonthView } from './month-view';
import {
  type CalendarAccess,
  useCalendarAccess,
  useCalendars,
  useCalendarStatus,
  useCalendarSyncNow,
} from './use-calendar';
import { WeekPlanner } from './week-planner';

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
  const rawView = sp.get('view');
  const view: CalendarViewMode = rawView === 'month' || rawView === 'list' ? rawView : 'week';
  const anchor = parseDayParam(sp.get('date'), today);
  const days = visibleDays(view, anchor);
  const range = queryRange(days);
  // Kept here, not in the mini calendar: the week is replaced by a skeleton while it loads.
  const [miniMonth, setMiniMonth] = useMiniCalendarMonth(
    startOfWeek(anchor, { weekStartsOn: WEEK_STARTS_ON }),
  );

  const access = useCalendarAccess();
  const { status, firstSync } = useCalendarStatus(access);
  const calendars = useCalendars();
  const shown = calendars.filter((c) => c.selected);
  // ?cal= picks one calendar; one no longer shown falls back to all.
  const cal = shown.find((c) => c.calendarId === sp.get('cal'))?.calendarId;
  const events = useListCalendarEvents(
    { ...range, ...(cal ? { calendarId: cal } : {}) },
    { query: { enabled: access === 'ready' } },
  );

  function go(update: { view?: CalendarViewMode; date?: Date | null; cal?: string | null }) {
    const params = new URLSearchParams(sp.toString());
    if (update.cal !== undefined) {
      if (update.cal) params.set('cal', update.cal);
      else params.delete('cal');
    }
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
  const unit = view === 'week' ? 'week' : 'month';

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
              {VIEW_LABEL[view]}
              <ChevronDown strokeWidth={1.6} aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup
              value={view}
              onValueChange={(v) => {
                go({ view: v === 'month' || v === 'list' ? v : 'week' });
              }}
            >
              <DropdownMenuRadioItem value="week">Week</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="month">Month</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="list">List</DropdownMenuRadioItem>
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
          <Legend calendars={shown} only={cal} />
          <span className="flex items-center gap-1.5 text-xs text-ink-muted">
            <span
              aria-hidden
              className="size-2.5 rounded-[3px] border border-dashed border-[#4F8A63] bg-[#1F3327]"
            />
            Time-blocked task
          </span>
          {shown.length > 1 && (
            <NativeSelect
              aria-label="Calendar"
              value={cal ?? ''}
              onChange={(e) => {
                go({ cal: e.target.value || null });
              }}
              className="h-9 w-48"
            >
              <option value="">All calendars</option>
              {shown.map((c) => (
                <option key={c.calendarId} value={c.calendarId}>
                  {c.summary}
                </option>
              ))}
            </NativeSelect>
          )}
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label={`Previous ${unit}`}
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
              aria-label={`Next ${unit}`}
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
          <WeekPlanner
            days={days}
            events={events.data ?? []}
            today={today}
            miniMonth={miniMonth}
            onMiniMonthChange={setMiniMonth}
            onPickDay={(day) => {
              go({ date: day });
            }}
          />
        ) : view === 'month' ? (
          <MonthView days={days} month={anchor} events={events.data ?? []} />
        ) : (
          <ListView days={days} events={events.data ?? []} />
        )}
      </section>
    </>
  );
}

const VIEW_LABEL: Record<CalendarViewMode, string> = { week: 'Week', month: 'Month', list: 'List' };

/**
 * Views.html legend: "Google Calendar", or one swatch per calendar in its
 * Google colour once there are several (just the picked one when filtered).
 */
function Legend({ calendars, only }: { calendars: UserCalendar[]; only?: string }) {
  const items = only ? calendars.filter((c) => c.calendarId === only) : calendars;
  if (items.length <= 1) {
    const c = items.at(0);
    return (
      <span className="flex items-center gap-1.5 text-xs text-ink-muted">
        <span
          aria-hidden
          className="size-2.5 rounded-[3px] border border-[#2A3A55] bg-[#1C2433]"
          style={
            c?.backgroundColor ? { boxShadow: `inset 2px 0 0 ${c.backgroundColor}` } : undefined
          }
        />
        {c && !c.primary ? c.summary : 'Google Calendar'}
      </span>
    );
  }
  return (
    <ul className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
      {items.map((c) => (
        <li key={c.calendarId} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="size-2.5 rounded-[3px]"
            style={{ background: c.backgroundColor ?? '#7FB2E8' }}
          />
          <span className="max-w-40 truncate">{c.summary}</span>
        </li>
      ))}
    </ul>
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
