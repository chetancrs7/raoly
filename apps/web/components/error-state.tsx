'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { Button } from '@/components/ui/button';

/** Body of the App Router error boundaries (app/error.tsx, app/(app)/error.tsx). */
export function ErrorState({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [retrying, startTransition] = useTransition();

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 text-center">
      <h1 className="font-display text-[34px] leading-tight font-normal">Something went wrong</h1>
      {/* In production Next.js replaces server error messages with a generic
          one; the digest matches the server log entry. */}
      <p className="text-sm text-ink-muted">{error.message}</p>
      {error.digest && <p className="text-xs text-ink-faint">Reference: {error.digest}</p>}
      <Button
        disabled={retrying}
        onClick={() => {
          // reset() alone only re-renders on the client, so a server component
          // that threw would never run again. Refetch the route, then reset.
          startTransition(() => {
            router.refresh();
            reset();
          });
        }}
      >
        {retrying ? 'Retrying…' : 'Try again'}
      </Button>
    </div>
  );
}
