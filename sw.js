/* Korvexa Cloud ERP — Auto-Updating Network-First Service Worker */
const CACHE_NAME = 'korvexa-cloud-auto-v20';

self.addEventListener('install', function (event) {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (k) {
          if (k !== CACHE_NAME) return caches.delete(k);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  // Always fetch latest files from network first; fallback to cache only when offline
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then(function (networkRes) {
        if (networkRes && networkRes.status === 200 && req.url.startsWith(self.location.origin)) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, clone);
          });
        }
        return networkRes;
      })
      .catch(function () {
        return caches.match(req);
      })
  );
});
