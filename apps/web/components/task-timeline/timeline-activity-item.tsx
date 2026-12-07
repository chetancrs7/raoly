import type { TaskActivity } from '@pm/shared';
import { format, parseISO } from 'date-fns';
import {
  ArrowRightLeft,
  CalendarClock,
  CalendarX2,
  CircleCheck,
  CircleDot,
  Flag,
  FolderInput,
  Link2,
  Link2Off,
  type LucideIcon,
  Pencil,
  Plus,
  RotateCcw,
  Tag,
  Type,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { blockLabel } from '@/components/calendar/use-time-blocks';
import { cn } from '@/lib/utils';

import { TimelineTime } from './timeline-time';

/** One line of activity: an icon, what happened (as it was then), and when. */
export function TimelineActivityItem({ activity }: { activity: TaskActivity }) {
  const { icon: Icon, tone, text } = describe(activity);
  return (
    <li className="flex items-start gap-3 py-0.5">
      <span
        aria-hidden
        className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', tone)}
      >
        <Icon strokeWidth={1.6} className="size-3.5" />
      </span>
      <p className="min-w-0 flex-1 pt-1 text-[13px] leading-snug text-ink-muted">
        {text} <TimelineTime iso={activity.createdAt} />
      </p>
    </li>
  );
}

const NEUTRAL = 'bg-raised text-ink-muted';

function describe(a: TaskActivity): { icon: LucideIcon; tone: string; text: ReactNode } {
  const p = a.payload;
  switch (a.kind) {
    case 'created':
      return { icon: Plus, tone: NEUTRAL, text: 'Created this task' };
    case 'completed':
      return { icon: CircleCheck, tone: 'bg-mint-tint text-mint', text: 'Completed this task' };
    case 'reopened':
      return { icon: RotateCcw, tone: NEUTRAL, text: 'Reopened this task' };
    case 'status_changed':
      return {
        icon: CircleDot,
        tone: NEUTRAL,
        text: fromTo('Changed status', str(p.fromLabel), str(p.toLabel)),
      };
    case 'priority_changed':
      return {
        icon: Flag,
        tone: 'bg-butter-tint text-butter',
        text: fromTo('Changed priority', str(p.fromLabel), str(p.toLabel)),
      };
    case 'project_changed':
      return {
        icon: FolderInput,
        tone: 'bg-lilac-tint text-lilac',
        text: fromTo('Moved', str(p.fromLabel) ?? 'another project', str(p.toLabel)),
      };
    case 'title_changed':
      return {
        icon: Type,
        tone: NEUTRAL,
        text: (
          <>
            Renamed from <Quoted>{str(p.from)}</Quoted> to <Quoted>{str(p.to)}</Quoted>
          </>
        ),
      };
    case 'description_changed':
      return { icon: Pencil, tone: NEUTRAL, text: 'Edited the description' };
    case 'due_changed': {
      const from = date(p.from);
      const to = date(p.to);
      return {
        icon: to ? CalendarClock : CalendarX2,
        tone: NEUTRAL,
        text: !to ? (
          <>Removed the due date{from && <> ({from})</>}</>
        ) : !from ? (
          <>
            Set the due date to <Strong>{to}</Strong>
          </>
        ) : (
          fromTo('Changed the due date', from, to)
        ),
      };
    }
    case 'tags_changed': {
      const added = strings(p.added);
      const removed = strings(p.removed);
      return {
        icon: Tag,
        tone: NEUTRAL,
        text: (
          <>
            {added.length > 0 && <>Added {tagList(added)}</>}
            {added.length > 0 && removed.length > 0 && '; '}
            {removed.length > 0 && (
              <>
                {added.length > 0 ? 'removed' : 'Removed'} {tagList(removed)}
              </>
            )}
          </>
        ),
      };
    }
    case 'dependency_added':
      return {
        icon: Link2,
        tone: 'bg-coral-tint text-coral',
        text: (
          <>
            Marked as blocked by <Quoted>{str(p.dependsOnTitle) ?? 'a deleted task'}</Quoted>
          </>
        ),
      };
    case 'dependency_removed':
      return {
        icon: Link2Off,
        tone: NEUTRAL,
        text: (
          <>
            No longer blocked by <Quoted>{str(p.dependsOnTitle) ?? 'a deleted task'}</Quoted>
          </>
        ),
      };
    case 'blocked_time': {
      const start = str(p.startAt);
      const end = str(p.endAt);
      const when = start && end ? blockLabel(start, end) : null;
      return {
        icon: p.moved ? ArrowRightLeft : CalendarClock,
        tone: 'bg-lilac-tint text-lilac',
        text: (
          <>
            {p.moved ? 'Moved the time block to' : 'Blocked time'}
            {when && (
              <>
                {p.moved ? ' ' : ': '}
                <Strong>{when}</Strong>
              </>
            )}
          </>
        ),
      };
    }
    case 'unblocked_time':
      return { icon: CalendarX2, tone: NEUTRAL, text: 'Removed the time block' };
  }
}

function fromTo(verb: string, from: string | null, to: string | null): ReactNode {
  return (
    <>
      {verb}
      {from && (
        <>
          {' '}
          from <Strong>{from}</Strong>
        </>
      )}
      {to && (
        <>
          {' '}
          to <Strong>{to}</Strong>
        </>
      )}
    </>
  );
}

function tagList(tags: string[]): ReactNode {
  return tags.map((t, i) => (
    <span key={t}>
      {i > 0 && ', '}
      <Strong>#{t}</Strong>
    </span>
  ));
}

function Strong({ children }: { children: ReactNode }) {
  return <span className="font-medium text-ink-soft">{children}</span>;
}

function Quoted({ children }: { children: ReactNode }) {
  return <Strong>“{children}”</Strong>;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
const date = (v: unknown): string | null => {
  const s = str(v);
  return s ? format(parseISO(s), 'EEE d MMM yyyy') : null;
};
