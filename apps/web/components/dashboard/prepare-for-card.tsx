'use client';

import { useGetUpcomingMeetingPreps } from '@pm/api-client';
import type { UpcomingMeeting } from '@pm/shared';
import { format, isToday, isTomorrow, parseISO } from 'date-fns';
import { CheckCircle2, Circle, Users } from 'lucide-react';
import Link from 'next/link';

import { useCalendarAccess } from '@/components/calendar/use-calendar';
import { MeetingPrepPanel } from '@/components/meeting-prep/meeting-prep-panel';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { WidgetShell } from '@/components/widget-shell';
import { cn } from '@/lib/utils';

import { RowsSkeleton } from './due-today-card';

/**
 * "Prepare for": meetings in the next 24 hours (timed, with other people on
 * them). A mint check means you've written prep notes; an empty circle, not
 * yet. Click one to write them right here.
 */
export function PrepareForCard({ className }: { className?: string }) {
  const access = useCalendarAccess();
  const upcoming = useGetUpcomingMeetingPreps({
    query: { enabled: access === 'ready', staleTime: 60_000 },
  });

  if (access === 'not_connected' || access === 'not_granted') {
    return (
      <WidgetShell
        title="Prepare for"
        href="/calendar"
        linkLabel="Calendar"
        className={className}
        isEmpty
        emptyState={
          <span>
            {access === 'not_connected'
              ? 'Connect Google to see your meetings. '
              : 'Allow Calendar access to see your meetings. '}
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

  const meetings = upcoming.data?.meetings ?? [];
  return (
    <WidgetShell
      title="Prepare for"
      href="/calendar"
      linkLabel="Calendar"
      isLoading={access === 'loading' || upcoming.isPending}
      isError={upcoming.isError && !upcoming.data}
      error={upcoming.error}
      onRetry={() => void upcoming.refetch()}
      retrying={upcoming.isRefetching}
      isEmpty={meetings.length === 0}
      emptyState="No meetings in the next 24 hours."
      skeleton={<RowsSkeleton rows={2} />}
      className={className}
    >
      <ul className="flex flex-col">
        {meetings.map((m) => (
          <MeetingRow key={`${m.calendarId} ${m.eventId}`} meeting={m} />
        ))}
      </ul>
    </WidgetShell>
  );
}

function MeetingRow({ meeting: m }: { meeting: UpcomingMeeting }) {
  const start = parseISO(m.eventStartAt);
  const day = isToday(start) ? 'Today' : isTomorrow(start) ? 'Tomorrow' : format(start, 'EEE');
  const Icon = m.hasNotes ? CheckCircle2 : Circle;

  return (
    <li>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`${m.eventTitle}, ${m.hasNotes ? 'prep written' : 'no prep yet'}. Open prep`}
            className="-mx-2 flex w-[calc(100%+16px)] items-start gap-2.5 rounded-[10px] px-2 py-2 text-left transition-colors duration-160 ease-raoly outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Icon
              className={cn('mt-0.5 size-4 shrink-0', m.hasNotes ? 'text-mint' : 'text-ink-faint')}
              strokeWidth={1.8}
              aria-hidden
            />
            <span className="min-w-0 flex-1">
              <span className={cn('block truncate text-sm', m.hasNotes && 'text-ink-muted')}>
                {m.eventTitle}
              </span>
              <span className="flex flex-wrap items-center gap-x-2 text-xs text-ink-faint">
                <span>
                  {day} {format(start, 'HH:mm')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="size-3" strokeWidth={1.6} aria-hidden />
                  {m.attendeeCount}
                </span>
                {m.relatedTaskCount > 0 && (
                  <span>
                    {m.relatedTaskCount} related {m.relatedTaskCount === 1 ? 'task' : 'tasks'}
                  </span>
                )}
              </span>
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          collisionPadding={16}
          className="max-h-[min(640px,var(--radix-popover-content-available-height))] w-[400px] max-w-[calc(100vw-32px)] gap-3 overflow-y-auto p-4"
        >
          <div>
            <p className="font-display text-base leading-snug font-medium break-words">
              {m.eventTitle}
            </p>
            <p className="text-xs text-ink-muted">
              {format(start, 'EEE d MMM')} · {format(start, 'HH:mm')}–
              {format(parseISO(m.eventEndAt), 'HH:mm')}
            </p>
          </div>
          <MeetingPrepPanel calendarId={m.calendarId} eventId={m.eventId} />
        </PopoverContent>
      </Popover>
    </li>
  );
}
