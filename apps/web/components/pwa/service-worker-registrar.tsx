'use client';

import { useEffect } from 'react';

/**
 * Registers /sw.js once the page has loaded, so installing it doesn't
 * compete with the first paint. Best-effort: where service workers aren't
 * available (private windows, some webviews), the app simply works online
 * only. Renders nothing.
 *
 * Production builds only. In `next dev` the /_next/static files aren't
 * content-hashed, so a cache-first worker would serve stale code after every
 * edit; a worker left over from a production run is removed instead.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    if (process.env.NODE_ENV !== 'production') {
      void navigator.serviceWorker.getRegistrations().then((regs) => {
        for (const reg of regs) void reg.unregister();
      });
      return;
    }

    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch((err: unknown) => {
        console.warn('Service worker registration failed:', err);
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);

  return null;
}
