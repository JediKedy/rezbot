/**
 * RezBot Service Worker v4.0
 * Strategy:
 *   - App Shell  → Cache First  (HTML, CSS, fonts, icons)
 *   - Quiz data  → Network First with cache fallback
 *   - Images     → Stale While Revalidate
 */

const CACHE_VERSION  = 'rezbot-v4';
const STATIC_CACHE   = `${CACHE_VERSION}-static`;
const DATA_CACHE     = `${CACHE_VERSION}-data`;
const IMAGE_CACHE    = `${CACHE_VERSION}-images`;

// ── Files to pre-cache on install ───────────────────────
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/script.js',
  '/manifest.json',
  // Add your question data files here, e.g.:
  // '/data/cardiology.json',
  // '/data/neurology.json',
];

// ── Font hosts we cache ──────────────────────────────────
const FONT_ORIGINS = [
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
];

// ────────────────────────────────────────────────────────
//  INSTALL  – pre-cache static shell
// ────────────────────────────────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(cache => {
      console.log('[SW] Pre-caching app shell');
      return cache.addAll(PRECACHE_URLS);
    }).then(() => self.skipWaiting())
  );
});

// ────────────────────────────────────────────────────────
//  ACTIVATE  – clean up old caches
// ────────────────────────────────────────────────────────
self.addEventListener('activate', event => {
  const allowedCaches = [STATIC_CACHE, DATA_CACHE, IMAGE_CACHE];
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => !allowedCaches.includes(k))
          .map(k => { console.log('[SW] Deleting old cache:', k); return caches.delete(k); })
      )
    ).then(() => self.clients.claim())
  );
});

// ────────────────────────────────────────────────────────
//  FETCH  – routing logic
// ────────────────────────────────────────────────────────
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and chrome-extension / ws requests
  if (request.method !== 'GET') return;
  if (!['http:', 'https:'].includes(url.protocol)) return;

  // ── Google Fonts: Cache First ─────────────────────────
  if (FONT_ORIGINS.some(o => request.url.startsWith(o))) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // ── Images: Stale While Revalidate ───────────────────
  if (request.destination === 'image' || /\.(png|jpg|jpeg|gif|webp|svg|ico)$/i.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE));
    return;
  }

  // ── JSON data files: Network First ────────────────────
  if (url.pathname.endsWith('.json') && !url.pathname.endsWith('manifest.json')) {
    event.respondWith(networkFirst(request, DATA_CACHE));
    return;
  }

  // ── App Shell (HTML, JS, CSS, fonts from own origin) ──
  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // ── Everything else: Network with cache fallback ──────
  event.respondWith(networkFirst(request, DATA_CACHE));
});

// ────────────────────────────────────────────────────────
//  STRATEGIES
// ────────────────────────────────────────────────────────

/** Cache First → Network fallback */
async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return offlineFallback(request);
  }
}

/** Network First → Cache fallback */
async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    return cached || offlineFallback(request);
  }
}

/** Stale While Revalidate */
async function staleWhileRevalidate(request, cacheName) {
  const cache  = await caches.open(cacheName);
  const cached = await cache.match(request);

  const fetchPromise = fetch(request).then(response => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => null);

  return cached || await fetchPromise || offlineFallback(request);
}

/** Offline fallback page / response */
function offlineFallback(request) {
  if (request.destination === 'document') {
    return caches.match('/index.html');
  }
  return new Response('', { status: 503, statusText: 'Offline' });
}

// ────────────────────────────────────────────────────────
//  BACKGROUND SYNC  – retry failed requests when online
// ────────────────────────────────────────────────────────
self.addEventListener('sync', event => {
  if (event.tag === 'sync-quiz-results') {
    event.waitUntil(syncQuizResults());
  }
});

async function syncQuizResults() {
  // Placeholder: send any queued results to your backend
  console.log('[SW] Background sync: quiz results');
}

// ────────────────────────────────────────────────────────
//  PUSH NOTIFICATIONS  (future use)
// ────────────────────────────────────────────────────────
self.addEventListener('push', event => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    self.registration.showNotification(data.title || 'RezBot', {
      body:  data.body  || 'Yeni sınaq mövcuddur!',
      icon:  '/icons/icon-192.png',
      badge: '/icons/icon-72.png',
      data:  { url: data.url || '/index.html' },
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if (client.url === '/' && 'focus' in client) return client.focus();
      }
      return clients.openWindow(event.notification.data?.url || '/');
    })
  );
});