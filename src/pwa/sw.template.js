// MoneyHub service worker. Placeholders are filled in by the build (scripts/sw-plugin.ts).
// Caches only the app's own static files; never touches user data (that lives in IndexedDB).
const VERSION = __VERSION__;
const FILES = __PRECACHE__;
const PREFIX = 'moneyhub-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  // No skipWaiting here: the user decides when to switch (update banner).
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(['./', ...FILES].map((f) => new Request(new URL(f, self.registration.scope), { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (!req.url.startsWith(self.registration.scope)) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const shell = await cache.match(new URL('index.html', self.registration.scope).href);
        if (shell) return shell;
      }
      return fetch(req);
    }),
  );
});
