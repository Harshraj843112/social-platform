/* Minimal, conservative service worker: makes the app installable and gives it
 * an offline shell, without ever serving stale API data. It only touches
 * same-origin GET requests; the API (a different origin) is never cached, so
 * money, calls and messages always hit the network. A new deploy takes over
 * immediately (skipWaiting + clients.claim) and old caches are cleared.
 * BUILD is replaced with a unique id at build time (see vite.config.js), so the
 * worker's bytes change every deploy and the browser installs the new version. */
const BUILD = '__BUILD_ID__';
const CACHE = 'sp-shell-' + BUILD;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('/')));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never touch the API / cross-origin

  // Navigations: network-first, fall back to the cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          caches.open(CACHE).then((cache) => cache.put('/', res.clone()));
          return res;
        })
        .catch(() => caches.match('/')),
    );
    return;
  }

  // Static assets: serve from cache, refresh in the background (stale-while-revalidate).
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((cache) => cache.put(request, res.clone()));
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
