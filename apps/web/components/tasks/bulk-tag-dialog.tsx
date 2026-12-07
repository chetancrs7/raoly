'use client';

import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 40;

/** Comma-separated tags, trimmed, each once. */
function parseTags(text: string): string[] {
  return [
    ...new Set(
      text
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ];
}

/** Tags to add to every selected task; tags they already have are kept. */
export function BulkTagDialog({
  open,
  onOpenChange,
  count,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  pending: boolean;
  onConfirm: (tags: string[]) => void;
}) {
  const [text, setText] = useState('');
  useEffect(() => {
    if (open) setText('');
  }, [open]);

  const tags = parseTags(text);
  const error =
    tags.length > MAX_TAGS
      ? `At most ${String(MAX_TAGS)} tags at a time`
      : tags.some((t) => t.length > MAX_TAG_LENGTH)
        ? `Each tag ${String(MAX_TAG_LENGTH)} characters or fewer`
        : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Add tags to {count} {count === 1 ? 'task' : 'tasks'}
          </DialogTitle>
          <DialogDescription>Added to each task’s own tags; nothing is removed.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (tags.length > 0 && !error) onConfirm(tags);
          }}
        >
          <Field data-invalid={Boolean(error)}>
            <FieldLabel htmlFor="bulk-tags">Tags</FieldLabel>
            <Input
              id="bulk-tags"
              value={text}
              autoFocus
              autoComplete="off"
              placeholder="design, ui, backlog"
              aria-invalid={Boolean(error)}
              onChange={(e) => {
                setText(e.target.value);
              }}
            />
            {error ? (
              <FieldError>{error}</FieldError>
            ) : (
              <FieldDescription>Separate tags with commas.</FieldDescription>
            )}
          </Field>
          {tags.length > 0 && !error && (
            <ul aria-label="Tags to add" className="-mt-2 flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <li key={t} className="rounded-chip bg-raised px-2 py-0.5 text-xs text-ink-soft">
                  #{t}
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={tags.length === 0 || Boolean(error) || pending}>
              {pending ? 'Adding…' : 'Add tags'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
