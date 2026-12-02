'use client';

import type { CalendarEvent } from '@pm/shared';
import { format, parseISO } from 'date-fns';
import { Clock, ExternalLink, MapPin, Repeat, Users, Video } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

import { type CalendarInfo, useCalendarInfo } from './use-calendar';

/**
 * Views.html event: a blue block, with a bar in its calendar's Google colour.
 * Click it for the details popover; editing happens in Google (the link at
 * the bottom). Tentative events are dashed.
 */
export function EventBlock({
  event,
  className,
  style,
  children,
}: {
  event: CalendarEvent;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const calendar = useCalendarInfo(event.calendarId);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${event.summary}, details`}
          className={cn(
            'block overflow-hidden rounded-[10px] border border-[#2A3A55] bg-[#1C2433] text-left outline-none',
            'transition-colors duration-160 ease-raoly hover:border-sky focus-visible:ring-2 focus-visible:ring-ring',
            event.status === 'tentative' && 'border-dashed opacity-80',
            className,
          )}
          style={{ ...style, boxShadow: `inset 3px 0 0 ${calendar.color}` }}
        >
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 gap-3 p-4">
        <EventDetail event={event} calendar={calendar} />
      </PopoverContent>
    </Popover>
  );
}

function EventDetail({ event, calendar }: { event: CalendarEvent; calendar: CalendarInfo }) {
  const description = event.description ? plainText(event.description) : '';
  const going = event.attendees.filter((a) => a.responseStatus === 'accepted').length;

  return (
    <>
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden
          className="mt-1.5 size-2.5 shrink-0 rounded-full"
          style={{ background: calendar.color }}
        />
        <div className="min-w-0 flex-1">
          <p className="font-display text-base leading-snug font-medium break-words">
            {event.summary}
          </p>
          <p className="text-xs text-ink-muted">
            {calendar.name}
            {event.status === 'tentative' && ' · tentative'}
          </p>
        </div>
        {event.recurringEventId && (
          <Repeat className="mt-1 size-3.5 shrink-0 text-ink-muted" aria-label="Repeats" />
        )}
      </div>

      <Row icon={Clock}>{whenText(event)}</Row>
      {event.location && <Row icon={MapPin}>{event.location}</Row>}
      {event.hangoutLink && (
        <Row icon={Video}>
          <a
            href={event.hangoutLink}
            target="_blank"
            rel="noreferrer"
            className="text-sky underline-offset-4 hover:underline"
          >
            Join Google Meet
          </a>
        </Row>
      )}
      {event.attendees.length > 0 && (
        <Row icon={Users}>
          {attendeeNames(event)}
          <span className="text-ink-faint">
            {' '}
            · {going} of {event.attendees.length} going
          </span>
        </Row>
      )}
      {description && (
        <p className="max-h-32 overflow-y-auto text-xs whitespace-pre-line text-ink-muted">
          {description}
        </p>
      )}
      {event.htmlLink && (
        <a
          href={event.htmlLink}
          target="_blank"
          rel="noreferrer"
          className="inline-flex w-fit items-center gap-1 text-xs text-ink-muted underline-offset-4 hover:text-ink hover:underline"
        >
          Open in Google Calendar
          <ExternalLink className="size-3" strokeWidth={1.6} aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      )}
    </>
  );
}

function Row({ icon: Icon, children }: { icon: typeof Clock; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 text-[13px]">
      <Icon className="mt-0.5 size-3.5 shrink-0 text-ink-muted" strokeWidth={1.6} aria-hidden />
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}

/**
 * "Wed 2 Dec · 09:30–10:00", "Thu 3 – Fri 4 Dec · All day". All-day dates
 * are UTC dates (see zCalendarEvent), read as such.
 */
function whenText(ev: CalendarEvent): string {
  if (ev.isAllDay) {
    const first = parseISO(ev.startsAt.slice(0, 10));
    const last = new Date(parseISO(ev.endsAt.slice(0, 10)).getTime() - 24 * 60 * 60 * 1000);
    return last > first
      ? `${format(first, 'EEE d')} – ${format(last, 'EEE d MMM')} · All day`
      : `${format(first, 'EEE d MMM')} · All day`;
  }
  const start = parseISO(ev.startsAt);
  const end = parseISO(ev.endsAt);
  const sameDay = format(start, 'yyyy-MM-dd') === format(end, 'yyyy-MM-dd');
  return sameDay
    ? `${format(start, 'EEE d MMM')} · ${format(start, 'HH:mm')}–${format(end, 'HH:mm')}`
    : `${format(start, 'EEE d MMM HH:mm')} – ${format(end, 'EEE d MMM HH:mm')}`;
}

/** "Ana, Ben +3": names where Google has them, else the email's name part. */
function attendeeNames(ev: CalendarEvent): string {
  const names = ev.attendees.map((a) => a.displayName ?? a.email.replace(/@.*/, ''));
  return names.length <= 2
    ? names.join(', ')
    : `${names.slice(0, 2).join(', ')} +${String(names.length - 2)}`;
}

/**
 * Google event descriptions can hold HTML (links, line breaks). Show them as
 * plain text: tags become line breaks or nothing, common entities decoded.
 * Never rendered as HTML, so nothing in a description can run.
 */
export function plainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
