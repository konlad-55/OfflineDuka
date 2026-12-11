// sw.js - StockWise service worker.
// App files: cache-first. API reads: network-first, cache fallback.
// Bump CACHE_NAME whenever you change files to refresh clients.
const CACHE_NAME = 'stockwise-v4';

const ASSETS = [
  './',
  './index.html',
  './login.html',
  './signup.html',
  './dashboard.html',
  './products.html',
  './new-order.html',
  './orders.html',
  './recommendations.html',
  './css/styles.css',
  './js/config.js',
  './js/db.js',
  './js/api.js',
  './js/auth.js',
  './js/sync.js',
  './js/ui.js',
  './js/dashboard.js',
  './js/products.js',
  './js/new-order.js',
  './js/orders.js',
  './js/recommendations.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return; // writes go through the app, never cached
  const url = new URL(request.url);

  // API calls: network first, fall back to the last cached response.
  if (url.pathname.includes('/api/')) {
    event.respondWith(networkFirst(request));
    return;
  }

  // App files: cache first, then network (and cache the result).
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match(request).then((r) => r || caches.match('./index.html')))
    );
    return;
  }
  event.respondWith(cacheFirst(request));
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) {
    const cache = await caches.open(CACHE_NAME);
    cache.put(request, res.clone());
  }
  return res;
}

async function networkFirst(request) {
  try {
    const res = await fetch(request);
    if (res.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, res.clone());
    }
    return res;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    return new Response(JSON.stringify({ message: 'Offline' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
