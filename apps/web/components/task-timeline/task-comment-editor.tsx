'use client';

import { TASK_COMMENT_MAX } from '@pm/shared';
import { useEffect, useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

/**
 * A comment box: Cmd/Ctrl+Enter submits, Escape cancels (when editing).
 * `onSubmit` resolves to true once saved, which clears a new comment's box.
 */
export function TaskCommentEditor({
  initial = '',
  submitLabel,
  pending,
  autoFocus,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  submitLabel: string;
  pending: boolean;
  autoFocus?: boolean;
  onSubmit: (body: string) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(initial);
  const hintId = useId();
  // Known only in the browser; "Ctrl" until then so the server render matches.
  const [mod, setMod] = useState('Ctrl');
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setMod('⌘');
  }, []);
  const body = text.trim();
  const tooLong = body.length > TASK_COMMENT_MAX;
  const canSubmit = body.length > 0 && !tooLong && !pending && body !== initial.trim();

  async function submit() {
    if (!canSubmit) return;
    if ((await onSubmit(body)) && !onCancel) setText('');
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Textarea
        value={text}
        autoFocus={autoFocus}
        // Editing: the caret starts after the text, not before it.
        onFocus={(e) => {
          const end = e.currentTarget.value.length;
          e.currentTarget.setSelectionRange(end, end);
        }}
        aria-label={onCancel ? 'Edit comment' : 'Add a comment'}
        aria-describedby={hintId}
        aria-invalid={tooLong}
        placeholder="Add a comment…"
        className="max-h-80 min-h-[72px] bg-canvas"
        onChange={(e) => {
          setText(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void submit();
          } else if (e.key === 'Escape' && onCancel) {
            e.preventDefault();
            onCancel();
          }
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={hintId} className={tooLong ? 'text-xs text-coral' : 'text-xs text-ink-faint'}>
          {tooLong
            ? `${(body.length - TASK_COMMENT_MAX).toLocaleString()} characters over the limit`
            : `**bold**, *italic*, \`code\`, [links](https://…), - lists · ${mod}+Enter to ${submitLabel.toLowerCase()}`}
        </p>
        <div className="flex items-center gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" size="sm" disabled={!canSubmit}>
            {pending ? 'Saving…' : submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
