// Scrooolls service worker: push notifications + offline reading.
const VERSION = 'v3';
const STATIC = 'static-' + VERSION;   // app code, fonts, icons, logos
const PAGES = 'pages-' + VERSION;     // the app's pages
const DATA = 'data-' + VERSION;       // stories, themes, genres, partners (last copy seen)
const IMAGES = 'images-' + VERSION;   // story pictures and logos
const KEEP = [STATIC, PAGES, DATA, IMAGES];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.addAll(['/']).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

async function cacheFirst(req, cacheName, max) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); if (max) trim(cacheName, max); }
  return res;
}

async function networkFirst(req, cacheName, fallbackUrl) {
  const c = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) c.put(req, res.clone());
    return res;
  } catch (e) {
    const hit = (await c.match(req)) || (fallbackUrl && (await c.match(fallbackUrl)));
    if (hit) return hit;
    throw e;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // App pages: fresh when online, last copy when offline
  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req, PAGES, '/'));
    return;
  }
  // App code, fonts, icons and logos never change at the same address
  if (url.origin === self.location.origin && (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/brand/') || url.pathname.startsWith('/journey/'))) {
    event.respondWith(cacheFirst(req, STATIC));
    return;
  }
  // Story pictures and partner logos
  if (url.pathname.includes('/storage/v1/object/public/')) {
    event.respondWith(cacheFirst(req, IMAGES, 300));
    return;
  }
  // Story data: fresh when online, last copy when offline (never sign-in requests)
  if (url.pathname.startsWith('/rest/v1/') && /\/rest\/v1\/(stories|themes|genres|partners|bookmarks|journey_content)/.test(url.pathname)) {
    event.respondWith(networkFirst(req, DATA));
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data && event.data.text() }; }
  const title = data.title || 'Scrooolls';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || 'A new story is waiting for you.',
      icon: '/icons/icon-192.png?v=2',
      badge: '/icons/badge-96.png?v=2',
      tag: data.tag || undefined,
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ('focus' in w) { w.navigate(url); return w.focus(); }
      }
      return self.clients.openWindow(url);
    })
  );
});
