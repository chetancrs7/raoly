'use client';

import type { Project, Task, TimeEntry } from '@pm/shared';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { ProjectDot } from '@/components/projects/project-dot';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatDuration, formatRange } from '@/lib/time-format';

import { DeleteTimeEntryDialog } from './delete-time-entry-dialog';
import { TimeEntryDialog } from './time-entry-dialog';

/** Changed more than a minute after it was saved (a stop-time tweak isn't an edit). */
function wasEdited(entry: TimeEntry) {
  return new Date(entry.updatedAt).getTime() - new Date(entry.createdAt).getTime() > 60_000;
}

/** Time.html entry row: time range, project ring, task/project + note, chips, duration, ⋯. */
export function TimeEntryRow({
  entry,
  project,
  task,
}: {
  entry: TimeEntry;
  project: Project | undefined;
  task: Task | undefined;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const title = task?.title ?? project?.name ?? 'Untitled';
  const note = [task ? project?.name : null, entry.description].filter(Boolean).join(' · ');

  return (
    <li className="group flex flex-wrap items-center gap-3 rounded-[14px] bg-raised p-3">
      <span className="w-24 shrink-0 text-xs text-ink-muted tabular-nums">
        {formatRange(entry.startedAt, entry.endedAt)}
      </span>
      <ProjectDot color={project?.color ?? null} />
      <div className="min-w-0 flex-[1_1_220px]">
        <div className="truncate text-sm">{title}</div>
        {note && <div className="truncate text-xs text-ink-muted">{note}</div>}
      </div>
      {wasEdited(entry) && <Badge variant="butter">Edited</Badge>}
      {entry.source === 'pomodoro' && <Badge variant="lilac">Pomodoro</Badge>}
      {entry.isBillable ? (
        <Badge variant="mint">Billable</Badge>
      ) : (
        <Badge variant="default">Non-billable</Badge>
      )}
      <span className="w-16 text-right font-display text-base tabular-nums">
        {formatDuration(entry.durationMinutes)}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Options for the ${formatRange(entry.startedAt, entry.endedAt)} entry`}
            className="opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100 sm:aria-expanded:opacity-100"
          >
            <MoreHorizontal strokeWidth={1.6} aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem
            onSelect={() => {
              setEditOpen(true);
            }}
          >
            <Pencil strokeWidth={1.6} aria-hidden /> Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              setDeleteOpen(true);
            }}
          >
            <Trash2 strokeWidth={1.6} aria-hidden /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <TimeEntryDialog open={editOpen} onOpenChange={setEditOpen} entry={entry} />
      <DeleteTimeEntryDialog entry={entry} open={deleteOpen} onOpenChange={setDeleteOpen} />
    </li>
  );
}
