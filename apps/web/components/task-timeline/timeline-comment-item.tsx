'use client';

import { useDeleteTaskComment, useUpdateTaskComment } from '@pm/api-client';
import type { TaskComment } from '@pm/shared';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/api-error';

import { MarkdownLite } from './markdown-lite';
import { TaskCommentEditor } from './task-comment-editor';
import { TimelineTime } from './timeline-time';

/** A comment in the timeline; its author can edit it in place or delete it. */
export function TimelineCommentItem({
  comment,
  authorName,
  mine,
  onChanged,
}: {
  comment: TaskComment;
  authorName: string;
  mine: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const update = useUpdateTaskComment();
  const remove = useDeleteTaskComment();
  const edited = comment.updatedAt !== comment.createdAt;

  return (
    <li className="group/comment flex gap-3">
      <span
        aria-hidden
        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-lilac-tint text-xs font-semibold text-lilac"
      >
        {authorName.trim().charAt(0).toUpperCase() || '?'}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 rounded-[14px] border border-border bg-raised px-3.5 py-3">
        <div className="flex items-center gap-2 text-[13px]">
          <span className="font-medium text-ink">{authorName}</span>
          <TimelineTime iso={comment.createdAt} />
          {edited && (
            <span
              className="text-xs text-ink-faint"
              title={`Edited ${new Date(comment.updatedAt).toLocaleString()}`}
            >
              (edited)
            </span>
          )}
          {mine && !editing && (
            <div className="ml-auto flex items-center gap-0.5 opacity-0 transition-opacity group-focus-within/comment:opacity-100 group-hover/comment:opacity-100 [@media(hover:none)]:opacity-100">
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7"
                aria-label="Edit comment"
                onClick={() => {
                  setEditing(true);
                }}
              >
                <Pencil strokeWidth={1.6} className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7 hover:text-coral"
                aria-label="Delete comment"
                disabled={remove.isPending}
                onClick={() => {
                  remove.mutate(
                    { id: comment.taskId, commentId: comment.id },
                    {
                      onSuccess: () => {
                        toast.success('Comment deleted');
                        void onChanged();
                      },
                      onError: (err) => {
                        toast.error(getErrorMessage(err));
                      },
                    },
                  );
                }}
              >
                <Trash2 strokeWidth={1.6} className="size-3.5" />
              </Button>
            </div>
          )}
        </div>
        {editing ? (
          <TaskCommentEditor
            initial={comment.body}
            submitLabel="Save"
            autoFocus
            pending={update.isPending}
            onCancel={() => {
              setEditing(false);
            }}
            onSubmit={async (body) => {
              try {
                await update.mutateAsync({
                  id: comment.taskId,
                  commentId: comment.id,
                  data: { body },
                });
                await onChanged();
                setEditing(false);
                return true;
              } catch (err) {
                toast.error(getErrorMessage(err));
                return false;
              }
            }}
          />
        ) : (
          <div className="text-sm leading-relaxed break-words text-[#D6D5CF]">
            <MarkdownLite text={comment.body} />
          </div>
        )}
      </div>
    </li>
  );
}
