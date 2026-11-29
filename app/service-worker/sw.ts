/// <reference lib="webworker" />
/**
 * Kelana service worker.
 *
 * Offline goal: the app opens and shows the last data it loaded. Trips already
 * live in localStorage (pinia persist), so the SW only has to keep the app shell
 * (JS/CSS/fonts, precached at build) and the pages/content the user has seen.
 *
 * - Pages:          network first (fresh flow after every deploy), cached copy
 *                   when offline, /offline.html when the page was never visited.
 * - Public content: network first for /api/guides, /places, /templates, /content.
 * - Images:         cache first, capped, so covers show offline.
 * - Never cached:   per-user API (trips, me, saved, billing), admin, auth.
 *
 * Updates use the "prompt" flow: a new SW waits until the page asks it to
 * activate (see core-pwa-update.vue), so nobody is reloaded mid-edit.
 */
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching'
import { registerRoute, setCatchHandler } from 'workbox-routing'
import { CacheFirst, NetworkFirst } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'
import { CacheableResponsePlugin } from 'workbox-cacheable-response'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string, revision: string | null }> }

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

const OFFLINE_URL = '/offline.html'
// /go/ redirects to a shop and counts a click: never cache it, never answer it offline
const PAGE_DENY = [/^\/admin/, /^\/en\/admin/, /^\/api\//, /^\/dev-login/, /^\/_/, /^\/go\//]

// Pages (HTML navigations)
registerRoute(
  ({ request, url }) =>
    request.mode === 'navigate' && url.origin === self.location.origin && !PAGE_DENY.some(re => re.test(url.pathname)),
  new NetworkFirst({
    cacheName: 'kelana-pages',
    networkTimeoutSeconds: 4,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 }),
    ],
  }),
)

// Public, read-only content (same data the server already caches with swr)
registerRoute(
  ({ request, url }) =>
    request.method === 'GET'
    && url.origin === self.location.origin
    && /^\/api\/(guides|places|templates|content)(\/|$)/.test(url.pathname),
  new NetworkFirst({
    cacheName: 'kelana-content',
    networkTimeoutSeconds: 5,
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 14 }),
    ],
  }),
)

// UI text (/_i18n/<build hash>/<locale>/messages.json). Without it an offline
// page shows raw keys like "tabs.days". The hash changes every build, so a
// cached copy never goes stale; old builds' files age out.
registerRoute(
  ({ request, url }) => request.method === 'GET' && url.origin === self.location.origin && url.pathname.startsWith('/_i18n/'),
  new CacheFirst({
    cacheName: 'kelana-i18n',
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 30 }),
    ],
  }),
)

// Images: local covers + remote photos (Supabase storage, etc.)
registerRoute(
  ({ request }) => request.destination === 'image',
  new CacheFirst({
    cacheName: 'kelana-images',
    plugins: [
      // 0 = opaque cross-origin response; still worth keeping for offline covers
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30, purgeOnQuotaError: true }),
    ],
  }),
)

// A navigation that failed with no cached copy -> the offline page
setCatchHandler(async ({ request }) => {
  if (request.destination === 'document' || request.mode === 'navigate') {
    // the precache may key it with or without the extension
    return (await matchPrecache(OFFLINE_URL)) || (await matchPrecache('/offline')) || Response.error()
  }
  return Response.error()
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})
