import type { Task, TaskPriority, TaskStatus } from '@pm/shared';
import { Clock } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import {
  type DueTone,
  formatDue,
  PRIORITY_CHIP,
  PRIORITY_LABEL,
  STATUS_CHIP,
  STATUS_LABEL,
} from '@/lib/tasks';
import { cn } from '@/lib/utils';

export function StatusChip({ status }: { status: TaskStatus }) {
  return (
    <Badge variant={STATUS_CHIP[status]}>
      {status === 'in_progress' && <span aria-hidden>●</span>}
      {STATUS_LABEL[status]}
    </Badge>
  );
}

export function PriorityChip({ priority }: { priority: TaskPriority }) {
  return <Badge variant={PRIORITY_CHIP[priority]}>{PRIORITY_LABEL[priority]}</Badge>;
}

// Tasks.html: overdue = coral on a dark coral border, today = sky; else neutral.
const DUE_TONE: Record<DueTone, string> = {
  overdue: 'border-[#5A2F2A] text-coral',
  today: 'border-[#2A3A55] text-sky',
  upcoming: 'border-border-strong text-ink-soft',
};

/** The design's due pill ("◷ Today"). Renders nothing without a due date. */
export function DuePill({
  task,
  className,
}: {
  task: Pick<Task, 'dueAt' | 'status'>;
  className?: string;
}) {
  const due = formatDue(task.dueAt, task.status);
  if (!due) return null;
  return (
    <span
      className={cn(
        'inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs whitespace-nowrap',
        DUE_TONE[due.tone],
        className,
      )}
    >
      <Clock className="size-3" strokeWidth={1.8} aria-hidden />
      {due.label}
      {due.tone === 'overdue' && <span className="sr-only">(overdue)</span>}
    </span>
  );
}

/** Tags are lilac in the design. Shows `max` and a "+n" for the rest. */
export function TagChips({ tags, max = 2 }: { tags: string[] | null; max?: number }) {
  if (!tags?.length) return null;
  const shown = tags.slice(0, max);
  const rest = tags.length - shown.length;
  return (
    <>
      {shown.map((t) => (
        <Badge key={t} variant="lilac">
          {t}
        </Badge>
      ))}
      {rest > 0 && <Badge variant="outline">+{rest}</Badge>}
    </>
  );
}
