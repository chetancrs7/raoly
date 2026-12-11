'use client';

import { useListCalendarEvents, useListUpcomingCalendarEvents } from '@pm/api-client';
import type { CalendarEvent } from '@pm/shared';
import { format, isToday, isTomorrow, parseISO, startOfDay } from 'date-fns';
import Link from 'next/link';

import { EventBlock } from '@/components/calendar/event-block';
import { useCalendarAccess } from '@/components/calendar/use-calendar';
import { Skeleton } from '@/components/ui/skeleton';
import { WidgetShell } from '@/components/widget-shell';
import { eventsOn, queryRange, timeLabel } from '@/lib/calendar';
import { useNow } from '@/lib/use-now';

const SHOWN = 6;

/** Where today's timeline puts it: its start, or 00:00 if it began before today. */
function startColumn(ev: CalendarEvent, now: Date): string {
  const start = parseISO(ev.startsAt);
  return start < startOfDay(now) ? '00:00' : format(start, 'HH:mm');
}

/** "Tomorrow 09:30", "Mon 7 Dec 14:00", "Today", for the next event. */
function whenLabel(ev: CalendarEvent): string {
  const start = parseISO(ev.isAllDay ? `${ev.startsAt.slice(0, 10)}T00:00:00` : ev.startsAt);
  const day = isToday(start)
    ? 'Today'
    : isTomorrow(start)
      ? 'Tomorrow'
      : format(start, 'EEE d MMM');
  return ev.isAllDay ? day : `${day} ${format(start, 'HH:mm')}`;
}

/**
 * Main.html "Calendar": today's events as a timeline (time, then a blue
 * block). With nothing today, the next few events instead.
 */
export function CalendarCard({ className }: { className?: string }) {
  const now = useNow();
  const access = useCalendarAccess();
  const ready = access === 'ready' && now !== null;
  const today = useListCalendarEvents(queryRange([now ?? new Date(0)]), {
    query: { enabled: ready },
  });
  const upcoming = useListUpcomingCalendarEvents({ query: { enabled: ready } });

  const todays = now ? eventsOn(today.data ?? [], now) : [];
  const next = (upcoming.data ?? []).filter((e) => !now || !eventsOn([e], now).length);

  if (access === 'not_connected' || access === 'not_granted') {
    return (
      <WidgetShell
        title="Calendar"
        href="/calendar"
        linkLabel="Week"
        className={className}
        isEmpty
        emptyState={
          <span>
            {access === 'not_connected'
              ? 'Connect Google to see today’s events. '
              : 'Allow Calendar access to see today’s events. '}
            <Link
              href="/settings/integrations"
              className="text-ink underline decoration-current/40 underline-offset-4 hover:decoration-current"
            >
              Integrations
            </Link>
          </span>
        }
      />
    );
  }

  return (
    <WidgetShell
      title="Calendar"
      href="/calendar"
      linkLabel="Week"
      isLoading={!ready || today.isPending || upcoming.isPending}
      isError={(today.isError && !today.data) || (upcoming.isError && !upcoming.data)}
      error={today.error ?? upcoming.error}
      onRetry={() => {
        void today.refetch();
        void upcoming.refetch();
      }}
      retrying={today.isRefetching || upcoming.isRefetching}
      isEmpty={todays.length === 0 && next.length === 0}
      emptyState="Nothing on your calendar for the next two weeks."
      skeleton={
        <div className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-[12px]" />
          ))}
        </div>
      }
      className={className}
    >
      {now && todays.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {todays.slice(0, SHOWN).map((e) => (
            <li key={e.id} className="flex items-stretch gap-3">
              <span className="w-12 shrink-0 pt-2.5 text-xs text-ink-faint tabular-nums">
                {e.isAllDay ? 'All day' : startColumn(e, now)}
              </span>
              <EventBlock event={e} className="min-w-0 flex-1 px-3 py-2.5">
                <div className="truncate text-sm">{e.summary}</div>
                <div className="truncate text-xs text-ink-muted">
                  {[timeLabel(e, now), e.location].filter(Boolean).join(' · ')}
                </div>
              </EventBlock>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] text-ink-muted">Nothing on your calendar today. Next up:</p>
          <ul className="flex flex-col gap-2">
            {next.slice(0, 3).map((e) => (
              <li key={e.id}>
                <EventBlock event={e} className="px-3 py-2.5">
                  <div className="truncate text-sm">{e.summary}</div>
                  <div className="truncate text-xs text-ink-muted">
                    {[whenLabel(e), e.location].filter(Boolean).join(' · ')}
                  </div>
                </EventBlock>
              </li>
            ))}
          </ul>
        </div>
      )}
    </WidgetShell>
  );
}
