/*
 * Heading outline (one h1, no skipped levels; keep it this way when adding
 * sections):
 *   h1 You’re offline
 */

import { WifiOff } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { buttonVariants } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Offline' };

// Precached by the service worker and shown for pages that weren't opened
// before the connection dropped. Static on purpose: no data, no session.
export const dynamic = 'force-static';

export default function OfflinePage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center outline-none"
    >
      <div className="flex size-12 items-center justify-center rounded-control bg-sky-tint text-sky">
        <WifiOff className="size-5" strokeWidth={1.6} aria-hidden />
      </div>
      <div className="flex max-w-sm flex-col gap-2">
        <h1 className="font-display text-2xl font-medium">You’re offline</h1>
        <p className="text-sm text-ink-muted">
          This page wasn’t opened before the connection dropped, so there’s no copy of it yet. Pages
          you’ve already visited still open, and time you log, tasks you complete and comments you
          add sync when you’re back.
        </p>
      </div>
      {/* Still offline, the client-side fetch fails and Next falls back to a
          full load, which the service worker serves from its cache. */}
      <Link href="/" prefetch={false} className={buttonVariants({ variant: 'secondary' })}>
        Go to the dashboard
      </Link>
    </main>
  );
}
