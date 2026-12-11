'use client';

import { getGetTaskTimelineQueryKey, getTaskTimeline } from '@pm/api-client';
import { useInfiniteQuery } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import { useSession } from '@/lib/auth-client';
import { QUEUED_DESCRIPTION, useOfflineMutation } from '@/lib/use-offline-mutation';

import { TaskCommentEditor } from './task-comment-editor';
import { TimelineActivityItem } from './timeline-activity-item';
import { TimelineCommentItem } from './timeline-comment-item';

const PAGE_SIZE = 20;

/**
 * The task page's "Activity" card: a comment box, then comments and changes
 * together, newest first, 20 at a time with "Load older". The query key
 * starts with /tasks, so any task mutation (edits, dependencies, time
 * blocks) refetches it.
 */
export function TaskTimeline({ taskId }: { taskId: string }) {
  const session = useSession();
  const me = session.data?.user;
  const timeline = useInfiniteQuery({
    queryKey: [...getGetTaskTimelineQueryKey(taskId), 'pages'],
    queryFn: ({ pageParam, signal }) =>
      getTaskTimeline(
        taskId,
        { limit: PAGE_SIZE, ...(pageParam ? { before: pageParam } : {}) },
        { signal },
      ),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  // Comments work offline too: queued, and posted when the connection is back.
  const create = useOfflineMutation();
  const items = timeline.data?.pages.flatMap((p) => p.items) ?? [];
  const refetch = () => timeline.refetch();

  return (
    <section
      aria-labelledby="task-activity-heading"
      className="flex min-w-0 flex-col gap-4 rounded-card border border-border bg-surface p-5"
    >
      <h2 id="task-activity-heading" className="font-display text-base font-medium">
        Activity
      </h2>

      <TaskCommentEditor
        submitLabel="Comment"
        pending={create.isPending}
        onSubmit={async (body) => {
          try {
            const { queued } = await create.mutate({
              kind: 'add-comment',
              payload: { taskId, data: { body } },
            });
            if (queued) toast.success('Comment saved', { description: QUEUED_DESCRIPTION });
            else await refetch();
            return true;
          } catch (err) {
            toast.error(getErrorMessage(err));
            return false;
          }
        }}
      />

      {timeline.isPending ? (
        <div className="flex flex-col gap-3" aria-label="Loading activity">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-7 rounded-full" />
              <Skeleton className="h-4 flex-1" />
            </div>
          ))}
        </div>
      ) : timeline.isError ? (
        <div className="flex items-center justify-between gap-3 text-sm text-ink-muted">
          <span>Couldn’t load the activity.</span>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-ink-faint">
          <MessageSquare strokeWidth={1.6} className="size-4" aria-hidden />
          No comments or changes yet.
        </p>
      ) : (
        <>
          <ol aria-label="Comments and changes, newest first" className="flex flex-col gap-3">
            {items.map((item) =>
              item.kind === 'comment' ? (
                <TimelineCommentItem
                  key={`c-${item.id}`}
                  comment={item.comment}
                  mine={item.comment.userId === me?.id}
                  authorName={item.comment.userId === me?.id ? me.name || 'You' : 'Someone'}
                  onChanged={refetch}
                />
              ) : (
                <TimelineActivityItem key={`a-${item.id}`} activity={item.activity} />
              ),
            )}
          </ol>
          {timeline.hasNextPage && (
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              disabled={timeline.isFetchingNextPage}
              onClick={() => void timeline.fetchNextPage()}
            >
              {timeline.isFetchingNextPage ? 'Loading…' : 'Load older'}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
