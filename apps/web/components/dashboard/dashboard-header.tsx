'use client';

import { format } from 'date-fns';
import { Clock, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';

import { TaskDialog } from '@/components/tasks/task-dialog';
import { TimeEntryDialog } from '@/components/time/time-entry-dialog';
import { Button } from '@/components/ui/button';
import { openCommandPalette, useModKey } from '@/lib/command-palette';
import { useNow } from '@/lib/use-now';

function greeting(hour: number): string {
  if (hour < 5) return 'Good night';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Main.html header: today's date, a greeting by the browser's clock, then
 * the quick actions: Search (the ⌘K palette), Log time, New task. Starting
 * a timer lives on the timer card below.
 */
export function DashboardHeader({
  name,
  onCustomize,
}: {
  name: string;
  /** Shows Customize (the layout editor); left out while editing. */
  onCustomize?: () => void;
}) {
  const now = useNow();
  const mod = useModKey();
  const firstName = name.trim().split(/\s+/)[0] || 'there';
  const [taskOpen, setTaskOpen] = useState(false);
  const [entryOpen, setEntryOpen] = useState(false);

  return (
    <header className="flex flex-wrap items-center gap-4">
      <div className="min-w-0 flex-[1_1_320px]">
        <p className="min-h-5 text-[13px] text-ink-muted">
          {now ? format(now, 'EEEE, d MMMM') : ''}
        </p>
        <h1 className="mt-1 font-display text-[34px] leading-tight font-normal">
          {now ? greeting(now.getHours()) : 'Hello'}, {firstName}
        </h1>
      </div>
      <div className="flex flex-wrap gap-3">
        {onCustomize && (
          <Button variant="ghost" onClick={onCustomize}>
            <SlidersHorizontal strokeWidth={1.6} aria-hidden /> Customize
          </Button>
        )}
        <Button
          variant="secondary"
          onClick={openCommandPalette}
          aria-keyshortcuts="Meta+K Control+K"
        >
          <Search strokeWidth={1.6} aria-hidden /> Search
          <span aria-hidden className="text-[11px] text-ink-faint">
            {mod}K
          </span>
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setEntryOpen(true);
          }}
        >
          <Clock strokeWidth={1.6} aria-hidden /> Log time
        </Button>
        <Button
          onClick={() => {
            setTaskOpen(true);
          }}
        >
          <Plus strokeWidth={1.8} aria-hidden /> New task
        </Button>
      </div>
      <TaskDialog open={taskOpen} onOpenChange={setTaskOpen} />
      <TimeEntryDialog open={entryOpen} onOpenChange={setEntryOpen} />
    </header>
  );
}
