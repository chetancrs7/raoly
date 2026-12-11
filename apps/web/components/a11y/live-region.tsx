'use client';

import { useEffect, useRef } from 'react';

import { registerAnnouncer } from '@/lib/a11y/announce';

/**
 * Two visually hidden live regions and the announcer that writes to them
 * (`announce()` in lib/a11y/announce.ts).
 *
 * - Polite: read once the screen reader finishes what it's saying.
 * - Assertive: interrupts. Only for failures that need attention now.
 *
 * aria-atomic reads the whole message, not just the part that changed.
 */
export function LiveRegion() {
  const politeRef = useRef<HTMLDivElement>(null);
  const assertiveRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    const unregister = registerAnnouncer((message, priority) => {
      const el = priority === 'assertive' ? assertiveRef.current : politeRef.current;
      if (!el) return;
      // Clear, then set on the next frame: the same message twice in a row
      // is otherwise no change, and some screen readers stay silent.
      el.textContent = '';
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.textContent = message;
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      unregister();
    };
  }, []);

  return (
    <>
      <div
        ref={politeRef}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      />
      <div
        ref={assertiveRef}
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        className="sr-only"
      />
    </>
  );
}
