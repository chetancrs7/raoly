'use client';

import type { AuditLogEntry } from '@pm/shared';
import { ChevronRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useId, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { AUDIT_ACTION_LABEL, type AuditNames, describeAuditEntry } from '@/lib/audit';
import { formatTime } from '@/lib/time-format';
import { cn } from '@/lib/utils';

import { AuditDiff } from './audit-diff';

const ACTION_VARIANT = {
  create: 'mint',
  update: 'butter',
  delete: 'coral',
  block: 'sky',
  unblock: 'lilac',
} as const satisfies Record<AuditLogEntry['action'], string>;

/** One change: action chip, summary and time; click to see the fields. */
export function AuditLogRow({ entry, names }: { entry: AuditLogEntry; names: AuditNames }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();

  return (
    <li className="flex flex-col rounded-[14px] bg-raised">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => {
          setOpen((v) => !v);
        }}
        className="flex min-h-12 items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors duration-160 ease-raoly outline-none hover:bg-inner-card focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronRight
          className={cn(
            'size-4 shrink-0 text-ink-faint transition-transform duration-160 ease-raoly',
            open && 'rotate-90',
          )}
          strokeWidth={1.6}
          aria-hidden
        />
        <Badge variant={ACTION_VARIANT[entry.action]} className="w-[78px]">
          {AUDIT_ACTION_LABEL[entry.action]}
        </Badge>
        <span className="min-w-0 flex-1 truncate text-[13px]">{describeAuditEntry(entry)}</span>
        <time dateTime={entry.createdAt} className="text-xs text-ink-faint tabular-nums">
          {formatTime(entry.createdAt)}
        </time>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={bodyId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="px-3 pt-1 pb-3">
              <AuditDiff entry={entry} names={names} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
