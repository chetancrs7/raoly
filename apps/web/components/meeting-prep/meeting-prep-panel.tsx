'use client';

import {
  getGetMeetingPrepQueryKey,
  getGetUpcomingMeetingPrepsQueryKey,
  useGetMeetingPrep,
  useListProjects,
  useSaveMeetingPrepNotes,
} from '@pm/api-client';
import { MEETING_NOTES_MAX, type MeetingPrep } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { ListChecks, StickyNote } from 'lucide-react';
import Link from 'next/link';
import { type KeyboardEvent, useId, useState } from 'react';
import { toast } from 'sonner';

import { ProjectDot } from '@/components/projects/project-dot';
import { PriorityChip } from '@/components/tasks/task-chips';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { getErrorMessage } from '@/lib/api-error';

import { MeetingBriefSection } from './meeting-brief';

/**
 * Meeting prep for one event: the AI brief (when AI is on), your notes (saved
 * with the button, or Ctrl/⌘+Enter) and open tasks that look related. Used in the event popover
 * and the dashboard's "Prepare for".
 */
export function MeetingPrepPanel({ calendarId, eventId }: { calendarId: string; eventId: string }) {
  const params = { eventId, calendarId };
  const prep = useGetMeetingPrep(params);

  if (prep.isPending) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-24 w-full rounded-[12px]" />
      </div>
    );
  }
  if (prep.isError) {
    return (
      <p className="text-xs text-coral">
        Couldn’t load prep: {getErrorMessage(prep.error)}{' '}
        <button type="button" className="underline" onClick={() => void prep.refetch()}>
          Retry
        </button>
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <MeetingBriefSection calendarId={prep.data.calendarId} eventId={prep.data.eventId} />
      {/* Re-seeded only when the saved notes change, never while you type over a refetch. */}
      <NotesEditor key={`${eventId}:${prep.data.notesUpdatedAt ?? 'new'}`} prep={prep.data} />
      <RelatedTasks prep={prep.data} />
    </div>
  );
}

function NotesEditor({ prep }: { prep: MeetingPrep }) {
  const qc = useQueryClient();
  const save = useSaveMeetingPrepNotes();
  const [text, setText] = useState(prep.notes);
  const id = useId();
  const dirty = text !== prep.notes;

  async function onSave() {
    try {
      await save.mutateAsync({
        data: {
          calendarId: prep.calendarId,
          eventId: prep.eventId,
          eventTitle: prep.eventTitle,
          eventStartAt: prep.eventStartAt,
          attendees: prep.attendees,
          notes: text,
        },
      });
      toast.success(text.trim() ? 'Prep notes saved' : 'Prep notes cleared');
      await Promise.all([
        qc.invalidateQueries({
          queryKey: getGetMeetingPrepQueryKey({
            eventId: prep.eventId,
            calendarId: prep.calendarId,
          }),
        }),
        qc.invalidateQueries({ queryKey: getGetUpcomingMeetingPrepsQueryKey() }),
      ]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && dirty && !save.isPending) {
      e.preventDefault();
      void onSave();
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="flex items-center gap-2 text-[13px] font-medium">
        <StickyNote className="size-3.5 text-ink-muted" strokeWidth={1.6} aria-hidden />
        Prep notes
      </label>
      <Textarea
        id={id}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
        }}
        onKeyDown={onKeyDown}
        maxLength={MEETING_NOTES_MAX}
        placeholder={
          'What do you want out of this meeting?\n• Questions to ask\n• Decisions needed\n• Context from last time'
        }
        className="max-h-56 min-h-28 text-[13px]"
      />
      <div className="flex items-center gap-2">
        <p className="flex-1 text-xs text-ink-faint">
          {dirty
            ? 'Unsaved changes'
            : prep.notesUpdatedAt
              ? `Saved ${formatDistanceToNow(new Date(prep.notesUpdatedAt), { addSuffix: true })}`
              : 'Not saved yet'}
        </p>
        <Button size="sm" disabled={!dirty || save.isPending} onClick={() => void onSave()}>
          {save.isPending ? 'Saving…' : 'Save notes'}
        </Button>
      </div>
    </div>
  );
}

function RelatedTasks({ prep }: { prep: MeetingPrep }) {
  const projects = useListProjects({ pageSize: 100 });
  const colorOf = (id: string) => projects.data?.items.find((p) => p.id === id)?.color ?? null;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="flex items-center gap-2 text-[13px] font-medium">
        <ListChecks className="size-3.5 text-ink-muted" strokeWidth={1.6} aria-hidden />
        Related tasks
      </p>
      {prep.relatedTasks.length === 0 ? (
        <p className="text-xs text-ink-faint">
          None found. Open tasks sharing a word with the title, or in a project it names, show here.
        </p>
      ) : (
        <ul className="flex flex-col">
          {prep.relatedTasks.map((t) => (
            <li key={t.id}>
              <Link
                href={`/tasks/${t.id}`}
                className="-mx-2 flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-[13px] transition-colors duration-160 ease-raoly hover:bg-raised"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{t.title}</span>
                  <span className="flex items-center gap-1.5 text-xs text-ink-faint">
                    <ProjectDot color={colorOf(t.projectId)} />
                    <span className="truncate">{t.projectName}</span>
                    {t.reason === 'same-project' && <span>· project in title</span>}
                  </span>
                </span>
                <PriorityChip priority={t.priority} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
