/* Korvexa Cloud ERP v11 — Service Worker
   Offline-first: cache core assets; pages network-first. */
const CACHE = 'korvexa-v11-cache-4';
const CORE = [
  './',
  'index.html',
  'login.html',
  'app.html',
  'platform.html',
  'manifest.json',
  'css/korvexa.css',
  'css/fonts.css',
  'assets/logo-full.png',
  'assets/logo-full-sm.png',
  'assets/logo-icon.png',
  'assets/logo-icon-192.png',
  'assets/fonts/cairo-arabic.woff2',
  'assets/fonts/cairo-latin.woff2',
  'assets/fonts/cairo-latin-ext.woff2',
  'js/kx-core.js',
  'js/kx-ui.js',
  'js/kx-auth.js',
  'js/kx-db.js',
  'js/kx-tax.js',
  'js/kx-saas.js',
  'js/kx-cloud.js',
  'js/kx-accounting.js',
  'js/kx-inventory.js',
  'js/kx-partners.js',
  'js/kx-sales.js',
  'js/kx-purchases.js',
  'js/kx-treasury.js',
  'js/kx-fleet.js',
  'js/kx-attendance.js',
  'js/kx-hr.js',
  'js/kx-marketing.js',
  'js/kx-sitebuilder.js',
  'js/kx-ai.js',
  'js/kx-reports.js',
  'js/kx-settings.js',
  'js/kx-app.js',
  'js/kx-login.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // pages: network-first with cache fallback
  if (req.headers.get('accept') && req.headers.get('accept').includes('text/html')) {
    e.respondWith(
      fetch(req).then(function (res) {
        const copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () { return caches.match(req).then(function (r) { return r || caches.match('login.html'); }); })
    );
    return;
  }
  // assets: cache-first
  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    })
  );
});
