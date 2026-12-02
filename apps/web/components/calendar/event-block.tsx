import type { CalendarEvent } from '@pm/shared';
import type { CSSProperties, ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Views.html event: a Google Calendar block, solid blue. Opens the event in
 * Google Calendar (editing happens there; Raoly only reads). Tentative events
 * are dashed.
 */
export function EventLink({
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
  const classes = cn(
    'block overflow-hidden rounded-[10px] border border-[#2A3A55] bg-[#1C2433] text-left outline-none',
    'transition-colors duration-160 ease-raoly hover:border-sky focus-visible:ring-2 focus-visible:ring-ring',
    event.status === 'tentative' && 'border-dashed opacity-80',
    className,
  );
  const title = [event.summary, event.location].filter(Boolean).join(' · ');
  return event.htmlLink ? (
    <a
      href={event.htmlLink}
      target="_blank"
      rel="noreferrer"
      title={title}
      className={classes}
      style={style}
    >
      {children}
    </a>
  ) : (
    <div title={title} className={classes} style={style}>
      {children}
    </div>
  );
}
