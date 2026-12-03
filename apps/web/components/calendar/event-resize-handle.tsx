'use client';

import { BLOCK_DURATION_MINUTES } from '@pm/shared';
import { type PointerEvent as ReactPointerEvent, useRef } from 'react';

import { cn } from '@/lib/utils';

/**
 * The bottom edge of a time block: drag it to change the duration, in
 * 5-minute steps from 5 minutes to 8 hours. Plain pointer events, not
 * dnd-kit (that's for moving between targets): the pointer is captured so
 * the gesture survives leaving the thin handle, and pointerdown stops
 * there so the block's own drag (move) never starts.
 */
export function EventResizeHandle({
  durationMinutes,
  pxPerMinute,
  onPreview,
  onResize,
}: {
  durationMinutes: number;
  pxPerMinute: number;
  /** The duration being dragged to, or null when the gesture ends. */
  onPreview: (minutes: number | null) => void;
  onResize: (minutes: number) => void;
}) {
  const start = useRef<{ y: number; minutes: number } | null>(null);

  const durationAt = (clientY: number): number => {
    const from = start.current ?? { y: clientY, minutes: durationMinutes };
    const raw = from.minutes + (clientY - from.y) / pxPerMinute;
    const snapped = Math.round(raw / BLOCK_DURATION_MINUTES.step) * BLOCK_DURATION_MINUTES.step;
    return Math.max(BLOCK_DURATION_MINUTES.min, Math.min(BLOCK_DURATION_MINUTES.max, snapped));
  };

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    // Before the block's drag listeners see it: this is a resize, not a move.
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { y: e.clientY, minutes: durationMinutes };
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!start.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    onPreview(durationAt(e.clientY));
  }

  function finish(e: ReactPointerEvent<HTMLDivElement>, commit: boolean) {
    if (!start.current) return;
    const minutes = durationAt(e.clientY);
    const from = start.current.minutes;
    start.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (commit && minutes !== from) {
      onResize(minutes);
    } else {
      onPreview(null);
    }
  }

  return (
    <div
      aria-hidden
      title="Drag to change the length"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => {
        finish(e, true);
      }}
      onPointerCancel={(e) => {
        finish(e, false);
      }}
      // A click on the handle (no drag) mustn't open the block's popover.
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className={cn(
        'absolute inset-x-0 bottom-0 h-2 cursor-ns-resize touch-none rounded-b-[10px]',
        'after:absolute after:inset-x-1/3 after:bottom-[3px] after:h-0.5 after:rounded-full',
        'after:bg-mint/0 after:transition-colors hover:after:bg-mint/70',
      )}
    />
  );
}
