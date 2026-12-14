/* Mirza Agha PWA service worker — offline shell + runtime cache */
const CACHE = 'mirzaagha-v3';
const SHELL = ['/mirzaagha/', '/mirzaagha/icon.svg', '/mirzaagha/site.webmanifest'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // static assets: cache-first (hashed → immutable)
  if (url.pathname.startsWith('/mirzaagha/_next/static/') || url.pathname === '/mirzaagha/icon.svg' || url.pathname.startsWith('/mirzaagha/fonts/')) {
    e.respondWith(
      caches.open(CACHE).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok) c.put(req, res.clone());
          return res;
        } catch {
          return hit || Response.error();
        }
      })
    );
    return;
  }

  // navigations: network-first with offline shell fallback
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put('/mirzaagha/', res.clone()));
          return res;
        })
        .catch(() => caches.match('/mirzaagha/').then((hit) => hit || Response.error()))
    );
    return;
  }

  // everything else: stale-while-revalidate
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res.ok) c.put(req, res.clone());
          return res;
        })
        .catch(() => hit);
      return hit || fetchPromise;
    })
  );
});
