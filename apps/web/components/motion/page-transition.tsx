'use client';

import { motion } from 'motion/react';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { DUR_BASE, EASE_OUT } from './stagger';

/**
 * Pages whose URL changes while they stay on screen: one key for all of
 * them, so they aren't remounted. /chat becomes /chat/:id as soon as a new
 * chat is saved, mid-reply.
 */
const SAME_SCREEN = ['/chat'];

function screenKey(pathname: string): string {
  return SAME_SCREEN.find((p) => pathname === p || pathname.startsWith(`${p}/`)) ?? pathname;
}

/**
 * The page under the rail fades and rises 6px in when the route changes.
 * Entrance only: the old page goes at once, since an exit would hold the
 * new one back. A new query string is the same page, so filters don't
 * replay it. With prefers-reduced-motion, MotionConfig keeps the fade and
 * drops the rise. (Scroll needs nothing: the window scrolls, and Next puts
 * it back at the top on navigation.)
 */
export function PageTransition({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const pathname = usePathname();
  return (
    <motion.div
      key={screenKey(pathname)}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DUR_BASE, ease: EASE_OUT }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
