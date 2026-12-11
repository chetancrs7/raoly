import { WifiOff } from 'lucide-react';
import type { Metadata } from 'next';

import { buttonVariants } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Offline' };

// Precached by the service worker and shown for pages that weren't opened
// before the connection dropped. Static on purpose: no data, no session.
export const dynamic = 'force-static';

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center">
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
      {/* A full page load, not a client-side transition: the router has nothing cached here. */}
      {}
      <a href="/" className={buttonVariants({ variant: 'secondary' })}>
        Go to the dashboard
      </a>
    </main>
  );
}
