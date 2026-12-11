'use client';

import { Fragment, useSyncExternalStore } from 'react';

import { Kbd } from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  formatKey,
  isMac,
  type Shortcut,
  SHORTCUT_GROUPS,
  SHORTCUTS,
} from '@/lib/keyboard/shortcuts';

function useMac(): boolean {
  return useSyncExternalStore(
    () => () => undefined,
    isMac,
    () => true,
  );
}

function Keys({ shortcut, mac }: { shortcut: Shortcut; mac: boolean }) {
  if (shortcut.sequence) {
    return (
      <>
        {shortcut.sequence.map((k, i) => (
          <Fragment key={k}>
            {i > 0 && <span className="text-[11px] text-ink-faint">then</span>}
            <Kbd>{formatKey(k, mac)}</Kbd>
          </Fragment>
        ))}
      </>
    );
  }
  return (
    <>
      {shortcut.keys?.map((k) => (
        <Kbd key={k}>{formatKey(k, mac)}</Kbd>
      ))}
    </>
  );
}

/**
 * Every shortcut, by group, from the registry (`?` anywhere, or "Keyboard
 * shortcuts" in the palette). The chips are Palette.html's.
 */
export function KeyboardHelpDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const mac = useMac();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            Press <Kbd>?</Kbd> anywhere to see this list. Shortcuts wait while you type in a field.
          </DialogDescription>
        </DialogHeader>
        {/* Focusable so arrow keys scroll it when it's taller than the screen. */}
        <div
          role="region"
          aria-label="Shortcut list"
          tabIndex={0}
          className="-mr-2 max-h-[65vh] overflow-y-auto rounded-[10px] pr-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {SHORTCUT_GROUPS.map((group) => {
              const items = SHORTCUTS.filter((s) => s.group === group);
              if (items.length === 0) return null;
              return (
                <section key={group} aria-labelledby={`keys-${group}`}>
                  <h3
                    id={`keys-${group}`}
                    className="mb-1.5 text-[11px] tracking-[0.08em] text-ink-faint uppercase"
                  >
                    {group === 'Tasks' ? 'Task list' : group}
                  </h3>
                  <ul className="flex flex-col">
                    {items.map((s) => (
                      <li
                        key={s.id}
                        className="flex min-h-9 items-center justify-between gap-3 border-b border-divider text-sm last:border-b-0"
                      >
                        <span className="text-ink-soft">{s.label}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          <Keys shortcut={s} mac={mac} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
        <p className="text-xs text-ink-faint">The task list keys work on Tasks in the list view.</p>
      </DialogContent>
    </Dialog>
  );
}
