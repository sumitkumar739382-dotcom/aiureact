/* Service Worker for Kashi Yuva Mahotsav 2027 — Consent-aware Offline-first PWA */
const SHELL_CACHE = 'kym-2027-v28';
const DATA_CACHE = 'kym-2027-data-v2';
const IMG_CACHE = 'kym-2027-img-v2';
const MAX_IMG_ENTRIES = 100;
const MAX_DATA_ENTRIES = 60;

// Controlled at runtime by SET_CACHE_ENABLED messages from the app
let cacheEnabled = true;

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/offline.html',
  '/404.html',
  '/privacy.html',
  '/manifest.webmanifest',
  '/css/fonts.css',
  '/assets/aistudio/desktop_f9cb57b1.jpg',
  '/assets/aistudio/mobile_d495e1e4.jpg',
  '/assets/aistudio/official_header_b626c0a2.png',
  '/assets/aistudio/official_footer_4e41f691.png',
  '/assets/aistudio/launcher_emblem_0a95ae86.jpg',
  '/assets/aistudio/venue_swatantrata_bhawan_29e4f8f8.jpg',
  '/assets/aistudio/venue_k_n_udupa_c11a1bd0.webp',
  '/assets/aistudio/venue_onkar_nath_21bf79da.jpg',
  '/assets/aistudio/venue_faculty_of_law_05ff92e3.jpg',
  '/assets/aistudio/venue_visual_arts_4c8a5e18.jpg',
];

const PUBLIC_SUPABASE_TABLES = [
  '/rest/v1/venues',
  '/rest/v1/events',
  '/rest/v1/event_slots',
  '/rest/v1/notices',
  '/rest/v1/contingents',
  '/rest/v1/festival_contacts',
  '/rest/v1/highlights',
  '/rest/v1/gallery_images',
  '/rest/v1/performances',
  '/rest/v1/app_config',
];

function isNeverCache(req, url) {
  if (req.method !== 'GET') return true;
  if (url.pathname.includes('/auth/')) return true;
  if (url.pathname.includes('/rpc/')) return true;
  if (url.pathname.includes('/rest/v1/staff')) return true;
  if (url.pathname.includes('/rest/v1/audit_log')) return true;
  if (url.pathname.includes('/rest/v1/imports')) return true;
  if (url.pathname.includes('/rest/v1/lost_found')) return true;
  if (url.pathname.includes('/functions/v1/')) return true;
  if (url.pathname.includes('/storage/v1/object/sign/')) return true;
  if (url.hostname === 'challenges.cloudflare.com') return true;
  if (url.hostname === 'script.google.com' || url.hostname === 'script.googleusercontent.com') return true;
  return false;
}

function isPublicSupabaseRead(url) {
  if (!url.hostname.endsWith('.supabase.co')) return false;
  return PUBLIC_SUPABASE_TABLES.some(
    (prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}?`),
  );
}

function isImageRequest(req, url) {
  if (req.destination === 'image') return true;
  return /\.(png|jpg|jpeg|webp|gif|svg|ico)$/i.test(url.pathname);
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    const excess = keys.length - maxEntries;
    for (let i = 0; i < excess; i += 1) {
      await cache.delete(keys[i]);
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  const keep = new Set([SHELL_CACHE, DATA_CACHE, IMG_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => !keep.has(n)).map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (event.data.type === 'SET_CACHE_ENABLED') {
    cacheEnabled = Boolean(event.data.enabled);
  } else if (event.data.type === 'CLEAR_DATA_CACHE') {
    event.waitUntil(caches.delete(DATA_CACHE));
  } else if (event.data.type === 'CLEAR_ALL_CACHES') {
    event.waitUntil(
      Promise.all([
        caches.delete(DATA_CACHE),
        caches.delete(IMG_CACHE),
        caches.delete(SHELL_CACHE),
      ]),
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (isNeverCache(req, url)) return;

  // Respect user opt-out for optional offline caching
  if (!cacheEnabled) {
    if (req.mode === 'navigate') {
      event.respondWith(
        fetch(req).catch(async () => (await caches.match('/offline.html')) || Response.error()),
      );
    }
    return;
  }

  // Navigation requests: network first, cached page, SPA shell, then /offline.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && url.origin === self.location.origin) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          if (url.origin === self.location.origin && !/\.[a-z0-9]+$/i.test(url.pathname)) {
            return (await caches.match('/index.html')) || (await caches.match('/offline.html'));
          }
          if (url.pathname === '/' || url.pathname === '/index.html') {
            return (await caches.match('/index.html')) || (await caches.match('/offline.html'));
          }
          return (await caches.match('/offline.html')) || Response.error();
        }),
    );
    return;
  }

  // Public Supabase REST reads: stale-while-revalidate with entry cap
  if (isPublicSupabaseRead(url)) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((res) => {
            if (res.ok) {
              cache.put(req, res.clone()).then(() => trimCache(DATA_CACHE, MAX_DATA_ENTRIES));
            }
            return res;
          })
          .catch(() => null);
        return cached || (await networkPromise) || Response.error();
      }),
    );
    return;
  }

  // Images: cache-first with entry cap
  if (isImageRequest(req, url)) {
    event.respondWith(
      caches.open(IMG_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (res.ok || res.type === 'opaque') {
            cache.put(req, res.clone()).then(() => trimCache(IMG_CACHE, MAX_IMG_ENTRIES));
          }
          return res;
        } catch {
          return cached || Response.error();
        }
      }),
    );
    return;
  }

  // Same-origin immutable fonts: cache-first
  if (url.origin === self.location.origin && url.pathname.startsWith('/fonts/')) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Same-origin static assets (CSS, JS, JSON, hashed Vite bundles): stale-while-revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => null);
        return cached || (await networkPromise) || Response.error();
      }),
    );
  }
});
