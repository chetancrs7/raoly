'use client';

import { ApiClientError } from '@pm/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { MotionConfig } from 'motion/react';
import { type ReactNode, useState } from 'react';

import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';

/** 4xx responses (validation, auth, not found) won't change on a retry. */
function isClientError(error: unknown): boolean {
  return error instanceof ApiClientError && error.status >= 400 && error.status < 500;
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // React Query's default staleTime is 0, so every mount refetches. Data
        // in a personal app changes slowly; mutations invalidate what they touch.
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        // Alt-tabbing back shouldn't fire one refetch per query on the page.
        refetchOnWindowFocus: false,
        // The default retries everything 3 times, 401/404/400 included.
        retry: (failureCount, error) => !isClientError(error) && failureCount < 2,
      },
      mutations: {
        // Mutations must fail loudly.
        retry: false,
      },
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  // One QueryClient per browser session. useState's initializer runs once, so
  // re-renders never replace the cache, and a module-level client would be
  // shared across requests during SSR.
  const [queryClient] = useState(makeQueryClient);

  return (
    <>
      <QueryClientProvider client={queryClient}>
        {/* reducedMotion="user": with prefers-reduced-motion, Motion skips
          transform/layout animations (docs/design: fades only). */}
        <MotionConfig reducedMotion="user">
          <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
        </MotionConfig>
        {process.env.NODE_ENV === 'development' && (
          // Bottom-right: the rail's account avatar sits bottom-left.
          <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-right" />
        )}
      </QueryClientProvider>
      {/* Outside the query provider so toasts work from anywhere. */}
      <Toaster richColors closeButton position="bottom-right" />
    </>
  );
}
