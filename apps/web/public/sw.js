// Raoly's service worker: installability, and pages you've opened keep
// working offline. README → PWA and offline.
//
//   /_next/static/*          cache-first (content-hashed, never changes)
//   /icons/*, manifest       cache-first
//   page navigations         network-first → cached copy → /offline
//   other same-origin GETs   network-first → cached copy (RSC payloads, fonts)
//   the API, cross-origin    not touched: always the network, never cached
//   anything but GET         not touched: offline writes go through the
//                            IndexedDB queue in the page (lib/offline-queue.ts)
//
// Bump CACHE_VERSION when the strategy changes: activate deletes every other
// cache. Registered in production builds only (components/pwa).

const CACHE_VERSION = 'v1';
const STATIC_CACHE = `raoly-static-${CACHE_VERSION}`;
const PAGE_CACHE = `raoly-pages-${CACHE_VERSION}`;
const OFFLINE_URL = '/offline';

// Kept small: every entry delays install. (Plus the offline page's own
// scripts and styles, found at install: see below.)
const PRECACHE_URLS = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      await cache.addAll(PRECACHE_URLS);
      // The offline page must also run with nothing else cached: its scripts
      // and styles (content-hashed, so read from its HTML) come along too.
      // Without them it fails to hydrate and shows the error page instead.
      const html = await (await cache.match(OFFLINE_URL))?.text();
      const assets = [...new Set(html?.match(/\/_next\/static\/[^"'\s)\\]+/g) ?? [])];
      await cache.addAll(assets);
    })(),
  );
  // A new version takes over at once instead of waiting for every tab to close.
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== STATIC_CACHE && k !== PAGE_CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

// Signing out clears the pages cache (they hold the signed-in user's data).
self.addEventListener('message', (event) => {
  if (event.data?.type === 'clear-pages') event.waitUntil(caches.delete(PAGE_CACHE));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Never writes: they must reach the server, or fail fast so the page queues them.
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // The API lives on its own origin (NEXT_PUBLIC_API_URL); same-origin /api
  // is skipped too, in case it's ever proxied. Both always go to the network.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/sw.js') return;

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(req, STATIC_CACHE));
    return;
  }
  if (url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(cacheFirst(req, STATIC_CACHE));
    return;
  }
  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req, { fallback: OFFLINE_URL }));
    return;
  }
  event.respondWith(networkFirst(req));
});

/**
 * Only plain successful same-origin responses are kept. Not redirects: a
 * signed-out visit to /tasks redirects to /login, and that must not be
 * replayed as /tasks later.
 */
function cacheable(res) {
  return res.ok && !res.redirected && res.type === 'basic';
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (cacheable(res)) await cache.put(req, res.clone());
    return res;
  } catch {
    return offlineResponse();
  }
}

async function networkFirst(req, { fallback } = {}) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const res = await fetch(req);
    if (cacheable(res)) await cache.put(req, res.clone());
    return res;
  } catch {
    const cached = await cache.match(req);
    if (cached) return cached;
    if (fallback) {
      const page = await caches.match(fallback);
      if (page) return page;
    }
    return offlineResponse();
  }
}

function offlineResponse() {
  return new Response('Offline', { status: 503, statusText: 'Offline' });
}
