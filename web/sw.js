/**
 * Pokopia V3 Service Worker — Instant Repeat Load Cache
 * - Cache-first for heavy immutable static assets (.glb, .wasm, .png, .jpg, /vendor/)
 * - Network-first with cache fallback for app shell (.html, .css, .js, .webmanifest)
 */
const CACHE_NAME = 'pokopia-v3-static-v1';

const IMMUTABLE_EXT_RE = /\.(glb|wasm|png|jpg|jpeg|svg|ico)$/i;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isImmutable = IMMUTABLE_EXT_RE.test(url.pathname) || url.pathname.includes('/vendor/');

  if (isImmutable) {
    // Heavy 3D GLBs, Draco WASM, Three.js vendor libs & icons: Cache-First (0-byte instant repeat loads!)
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((resp) => {
            if (resp && resp.ok) {
              cache.put(req, resp.clone()).catch(() => {});
            }
            return resp;
          });
        })
      )
    );
    return;
  }

  // App shell (HTML / CSS / JS / manifest): Network-First so updates land immediately, with offline cache fallback
  event.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy).catch(() => {}));
        }
        return resp;
      })
      .catch(() => caches.match(req))
  );
});
