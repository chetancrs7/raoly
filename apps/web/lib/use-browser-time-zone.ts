'use client';

import { useSyncExternalStore } from 'react';

const noSubscribe = () => () => undefined;
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/**
 * The browser's IANA time zone (e.g. "Europe/London"), null on the server and
 * the first client render, so nothing zone-dependent mismatches the server HTML.
 */
export function useBrowserTimeZone(): string | null {
  return useSyncExternalStore(noSubscribe, browserZone, () => null);
}
