'use client';

import { getGetGoogleStatusQueryKey, useStartGoogleConnect } from '@pm/api-client';
import { GOOGLE_CONNECT_ERRORS } from '@pm/shared';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { getErrorMessage } from '@/lib/api-error';

import { CONNECT_ERROR_MESSAGES } from './google-services';

/** Leaves for Google's consent screen, which comes back to `returnTo`. */
export function useConnectGoogle(returnTo: string) {
  const start = useStartGoogleConnect();
  const [redirecting, setRedirecting] = useState(false);

  async function connect() {
    try {
      const { authUrl } = await start.mutateAsync({ data: { returnTo } });
      setRedirecting(true);
      // Google's consent screen is another site: a full page navigation.
      window.location.assign(authUrl);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return { connect, busy: start.isPending || redirecting };
}

/** After Google: `?connected=1` or `?error=…` → a toast, then a clean URL. */
export function useGoogleConnectResult() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const connected = sp.get('connected');
    const error = sp.get('error');
    if (!connected && !error) return;
    const key = sp.toString();
    if (handled.current === key) return; // once, also under Strict Mode's double effect
    handled.current = key;

    if (connected === '1') {
      toast.success('Google connected');
      void qc.invalidateQueries({ queryKey: getGetGoogleStatusQueryKey() });
    } else if (error) {
      const known = GOOGLE_CONNECT_ERRORS.find((e) => e === error);
      toast.error(known ? CONNECT_ERROR_MESSAGES[known] : 'Couldn’t connect Google. Try again.');
    }
    router.replace(pathname, { scroll: false });
  }, [sp, router, pathname, qc]);
}
