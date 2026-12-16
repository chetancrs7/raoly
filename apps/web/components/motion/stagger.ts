'use client';

import type { Transition, Variants } from 'motion/react';
import { useEffect, useState } from 'react';

/*
 * The app's motion values, from docs/design (tokens.css): --raoly-ease-out,
 * --raoly-dur-fast (hover / press) and --raoly-dur-base (cards, drawers,
 * entrances). docs/features.md → Motion principles.
 */
export const EASE_OUT = [0.2, 0.8, 0.2, 1] as const;
export const DUR_FAST = 0.16;
export const DUR_BASE = 0.24;

/** 30ms between list items, but never more than 300ms in all, however long the list. */
export const STAGGER_PER_ITEM = 0.03;
export const STAGGER_CAP = 0.3;

export function staggerDelay(index: number): number {
  return Math.min(index * STAGGER_PER_ITEM, STAGGER_CAP);
}

export function enterTransition(index = 0): Transition {
  return { delay: staggerDelay(index), duration: DUR_BASE, ease: EASE_OUT };
}

/**
 * A list whose items fade and rise in one after another, the delay capped
 * (unlike `staggerChildren`, which grows with the list):
 *
 *   <motion.ul initial="hidden" animate="visible" variants={listVariants}>
 *     {items.map((item, i) => (
 *       <motion.li key={item.id} custom={i} variants={itemVariants}>…</motion.li>
 *     ))}
 *   </motion.ul>
 *
 * With prefers-reduced-motion, MotionConfig drops the rise; the fade stays.
 */
export const listVariants: Variants = { hidden: {}, visible: {} };

export const itemVariants: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: (index: number) => ({ opacity: 1, y: 0, transition: enterTransition(index) }),
};

/**
 * True until the list has been shown once with its items (`ready`: the data
 * is in), false after. Items shown then stagger in; items added later (a
 * new task) enter at once instead of waiting for their place in the queue.
 */
export function useFirstPaint(ready = true): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (ready && !shown) setShown(true);
  }, [ready, shown]);
  return !shown;
}
