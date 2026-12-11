'use client';

import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useRef } from 'react';

/**
 * The app shell's <main>: the skip link's target, and where focus goes
 * after every client-side navigation, so keyboard and screen-reader users
 * start at the new page instead of on the link they left from.
 *
 * tabIndex={-1}: focusable from code, not in the Tab order. No ring: focus
 * moved here by navigation, not by Tab. The first render is left alone, so
 * a fresh page load still starts at the skip link.
 */
export function MainContent({ className, children }: { className?: string; children: ReactNode }) {
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    ref.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <main ref={ref} id="main-content" tabIndex={-1} className={className}>
      {children}
    </main>
  );
}
