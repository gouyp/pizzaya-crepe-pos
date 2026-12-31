const CACHE_NAME = 'pizzaya-crepe-v2';
const ASSETS = [
  './',
  './index.html',
  './download.html',
  './manifest.json',
  './css/styles.css',
  './js/store.js',
  './js/ui.js',
  './js/app.js',
  './js/views/dashboard.js',
  './js/views/pos.js',
  './js/views/tables.js',
  './js/views/kds.js',
  './js/views/shifts.js',
  './js/views/menu.js',
  './js/views/inventory.js',
  './js/views/reports.js',
  './js/views/qr.js',
  './js/views/settings.js',
  './assets/logo.jpg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((c) =>
      Promise.allSettled(ASSETS.map((url) => c.add(url).catch(() => {})))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request).catch(() => cached))
  );
});
