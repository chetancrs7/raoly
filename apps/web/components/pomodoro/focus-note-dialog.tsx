'use client';

import { useUpdateTimeEntry } from '@pm/api-client';
import { useId, useState } from 'react';
import { toast } from 'sonner';

import { useInvalidateTime } from '@/components/timer/use-timer';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { getErrorMessage } from '@/lib/api-error';
import { askFocusNote, useFocusNote } from '@/lib/focus-note';
import { formatDuration } from '@/lib/time-format';

/**
 * "What did you do?" after a pomodoro ends on /focus. The entry is already
 * logged; this only replaces its description (PATCH /time-entries/:id).
 * Skip leaves it as it was. The break, if any, carries on behind it.
 */
export function FocusNoteDialog() {
  const note = useFocusNote();
  return (
    <Dialog
      open={note !== null}
      onOpenChange={(open) => {
        if (!open) askFocusNote(null);
      }}
    >
      <DialogContent className="sm:max-w-md">
        {/* Keyed by entry, so each session starts from its own description. */}
        {note && <NoteForm key={note.entryId} {...note} />}
      </DialogContent>
    </Dialog>
  );
}

function NoteForm({
  entryId,
  description,
  durationMinutes,
}: {
  entryId: string;
  description: string | null;
  durationMinutes: number;
}) {
  const id = useId();
  const [text, setText] = useState(description ?? '');
  const update = useUpdateTimeEntry();
  const invalidate = useInvalidateTime();
  const changed = text.trim() !== (description ?? '').trim();

  async function save() {
    if (!changed || !text.trim()) {
      askFocusNote(null);
      return;
    }
    try {
      await update.mutateAsync({ id: entryId, data: { description: text.trim() } });
      toast.success('Session note saved');
      askFocusNote(null);
      await invalidate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <DialogHeader>
        <DialogTitle>Session done · {formatDuration(durationMinutes)} logged</DialogTitle>
        <DialogDescription>
          What did you get done? It becomes the time entry’s description.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          What did you do? <span className="font-normal text-ink-faint">(optional)</span>
        </label>
        <Textarea
          id={id}
          value={text}
          autoFocus
          maxLength={2000}
          rows={3}
          placeholder="Finished the endpoints, hit a snag with auth, picking it up tomorrow…"
          onChange={(e) => {
            setText(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void save();
            }
          }}
        />
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            askFocusNote(null);
          }}
        >
          Skip
        </Button>
        <Button type="submit" disabled={update.isPending || !changed || !text.trim()}>
          {update.isPending ? 'Saving…' : 'Save note'}
        </Button>
      </DialogFooter>
    </form>
  );
}
