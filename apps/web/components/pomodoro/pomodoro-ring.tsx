'use client';

import { motion } from 'motion/react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export type PomodoroView = 'idle' | 'focus' | 'break';

const SIZE = 340;
const RADIUS = 156;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Focus.html's ring: a 6px track with the remaining time drawn over it,
 * shrinking clockwise from the top. Each tick eases over 0.4s (a little longer
 * than the second it covers), so it creeps rather than jumps. Off-white while
 * focusing, mint on a break, faint while idle.
 */
export function PomodoroRing({
  totalSeconds,
  remainingSeconds,
  view,
  children,
}: {
  totalSeconds: number;
  remainingSeconds: number;
  view: PomodoroView;
  children: ReactNode;
}) {
  const fraction = totalSeconds > 0 ? Math.min(1, Math.max(0, remainingSeconds / totalSeconds)) : 1;

  return (
    <div className="relative aspect-square w-[min(340px,80vw)]">
      <svg
        viewBox={`0 0 ${String(SIZE)} ${String(SIZE)}`}
        className="size-full -rotate-90"
        aria-hidden
      >
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          className="fill-none stroke-raised"
          strokeWidth={6}
        />
        <motion.circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          className={cn(
            'fill-none transition-[stroke] duration-240 ease-raoly',
            view === 'focus' && 'stroke-ink',
            view === 'break' && 'stroke-mint',
            view === 'idle' && 'stroke-ink-faint/50',
          )}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          initial={false}
          animate={{ strokeDashoffset: CIRCUMFERENCE * (1 - fraction) }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5">
        {children}
      </div>
    </div>
  );
}
