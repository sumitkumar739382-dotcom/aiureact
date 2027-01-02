/* Service Worker for Kashi Yuva Mahotsav 2027 — Consent-aware Offline-first PWA */
const SHELL_CACHE = 'kym-2027-v52';
const DATA_CACHE = 'kym-2027-data-v4';
const IMG_CACHE = 'kym-2027-img-v4';
const MAX_IMG_ENTRIES = 100;
const MAX_DATA_ENTRIES = 60;
const CACHE_FLAG_URL = '/__kym_cache_enabled';

// Populated in dist/sw.js at build time by vite.config.ts (excludes AdminPage)
const BUILD_PRECACHE_ID = 'dev';
const BUILD_PRECACHE_URLS = [];

// null = hydrate from Cache Storage; boolean = explicit runtime choice from app
let cacheEnabled = null;

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/offline.html',
  '/404.html',
  '/privacy.html',
  '/favicon.ico',
  '/manifest.webmanifest',
  '/css/fonts.css',
  '/css/style.css',
  '/images/banner-desktop.webp',
  '/images/banner-mobile.webp',
  '/images/official_header.png',
  '/images/official_footer.png',
  '/images/launcher_emblem.jpg',
  '/images/img_bhu_hero_banner.webp',
  '/images/img_cultural_music_dance.webp',
  '/images/img_theatre_literary_arts.webp',
  '/images/venues/venue_swatantrata_bhawan.jpg',
  '/images/venues/venue_k_n_udupa.webp',
  '/images/venues/venue_onkar_nath.jpg',
  '/images/venues/venue_visual_arts.jpg',
  '/icons/icon-192.png',
  '/icons/apple-touch-icon.png',
  '/fonts/playfair-display-latin-600.woff2',
  '/fonts/playfair-display-latin-700.woff2',
  '/fonts/plus-jakarta-sans-latin-400.woff2',
  '/fonts/plus-jakarta-sans-latin-500.woff2',
  '/fonts/plus-jakarta-sans-latin-600.woff2',
  '/fonts/plus-jakarta-sans-latin-700.woff2',
];

const PUBLIC_SUPABASE_TABLES = [
  '/rest/v1/venues',
  '/rest/v1/events',
  '/rest/v1/event_slots',
  '/rest/v1/notices',
  '/rest/v1/daily_bites',
  '/rest/v1/contingents',
  '/rest/v1/festival_contacts',
  '/rest/v1/highlights',
  '/rest/v1/performances',
  '/rest/v1/app_config',
];

function isAdminAssetPath(pathname) {
  return /(?:^|\/)AdminPage-[^/]+\.(?:m?js|css)$/i.test(pathname);
}

function isHashedAssetPath(pathname) {
  return /^\/assets\/.+-[A-Za-z0-9_-]{6,}\.(?:m?js|css|woff2?|png|jpe?g|webp|svg|gif)$/i.test(
    pathname,
  );
}

function isCopyableOnUpgrade(pathname) {
  return isHashedAssetPath(pathname) || pathname.startsWith('/fonts/');
}

function getAllPrecacheUrls() {
  const unique = new Set();
  for (const url of PRECACHE_URLS) unique.add(url);
  for (const url of BUILD_PRECACHE_URLS) {
    if (typeof url === 'string' && !isAdminAssetPath(url)) {
      unique.add(url);
    }
  }
  return [...unique];
}

function isCacheableStaticResponse(url, res) {
  if (!res || !res.ok) return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (/\.(?:m?js|css)$/i.test(url.pathname) && ct.includes('text/html')) {
    return false;
  }
  return true;
}

async function readPersistedCacheFlag() {
  try {
    const names = await caches.keys();
    const ordered = [
      SHELL_CACHE,
      ...names.filter(
        (n) => n !== SHELL_CACHE && n.startsWith('kym-2027-') && n !== DATA_CACHE && n !== IMG_CACHE,
      ),
    ];
    for (const name of ordered) {
      if (!names.includes(name)) continue;
      const cache = await caches.open(name);
      const flag = await cache.match(CACHE_FLAG_URL);
      if (flag) {
        return (await flag.text()) === '1';
      }
    }
  } catch {
    // ignore Cache Storage errors
  }
  return false;
}

async function isCacheEnabledNow() {
  if (typeof cacheEnabled === 'boolean') return cacheEnabled;
  const persisted = await readPersistedCacheFlag();
  if (cacheEnabled === null) {
    cacheEnabled = persisted;
  }
  return Boolean(cacheEnabled);
}

async function writeCacheEnabledFlag(enabled) {
  try {
    if (enabled) {
      const cache = await caches.open(SHELL_CACHE);
      await cache.put(
        CACHE_FLAG_URL,
        new Response('1', { headers: { 'Content-Type': 'text/plain' } }),
      );
    } else if (await caches.has(SHELL_CACHE)) {
      const cache = await caches.open(SHELL_CACHE);
      await cache.delete(CACHE_FLAG_URL);
    }
  } catch {
    // ignore
  }
}

async function openPreviousShellCaches() {
  try {
    const names = await caches.keys();
    const prevNames = names.filter(
      (n) =>
        n !== SHELL_CACHE &&
        n.startsWith('kym-2027-') &&
        n !== DATA_CACHE &&
        n !== IMG_CACHE,
    );
    return Promise.all(prevNames.map((n) => caches.open(n)));
  } catch {
    return [];
  }
}

async function precacheAppAssets() {
  if (cacheEnabled === false) return;
  const cache = await caches.open(SHELL_CACHE);
  await writeCacheEnabledFlag(true);
  const prevCaches = await openPreviousShellCaches();
  const urls = getAllPrecacheUrls();
  await Promise.allSettled(
    urls.map(async (rawUrl) => {
      if (cacheEnabled === false) return;
      const parsed = new URL(rawUrl, self.location.origin);
      if (isAdminAssetPath(parsed.pathname)) return;
      const existing = await cache.match(rawUrl);
      if (existing) return;
      if (isCopyableOnUpgrade(parsed.pathname)) {
        for (const prevCache of prevCaches) {
          const prevHit = await prevCache.match(rawUrl);
          if (prevHit && isCacheableStaticResponse(parsed, prevHit)) {
            if (cacheEnabled === false) return;
            await cache.put(rawUrl, prevHit);
            return;
          }
        }
      }
      const res = await fetch(rawUrl);
      if (cacheEnabled === false) return;
      if (isCacheableStaticResponse(parsed, res)) {
        await cache.put(rawUrl, res);
      }
    }),
  );
}

function isNeverCache(req, url) {
  if (req.method !== 'GET') return true;
  if (isAdminAssetPath(url.pathname)) return true;
  if (url.pathname === CACHE_FLAG_URL) return true;
  if (
    url.pathname.startsWith('/@vite/') ||
    url.pathname.startsWith('/@fs/') ||
    url.pathname.startsWith('/@id/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return true;
  }
  if (url.pathname.includes('/auth/')) return true;
  if (url.pathname.includes('/rpc/')) return true;
  if (url.pathname.includes('/rest/v1/staff')) return true;
  if (url.pathname.includes('/rest/v1/audit_log')) return true;
  if (url.pathname.includes('/rest/v1/imports')) return true;
  if (url.pathname.includes('/rest/v1/lost_found')) return true;
  if (url.pathname.includes('/rest/v1/gallery_images')) return true;
  if (url.pathname.includes('/functions/v1/')) return true;
  if (url.pathname.includes('/storage/v1/object/sign/')) return true;
  if (url.hostname === 'challenges.cloudflare.com') return true;
  if (url.hostname === 'script.google.com' || url.hostname === 'script.googleusercontent.com') return true;
  if (url.hostname === 'www.youtube-nocookie.com' || url.hostname === 'www.youtube.com') return true;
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
    isCacheEnabledNow()
      .then((enabled) => (enabled ? precacheAppAssets() : undefined))
      .then(() => self.skipWaiting()),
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
    const enabled = Boolean(event.data.enabled);
    cacheEnabled = enabled;
    event.waitUntil(enabled ? precacheAppAssets() : writeCacheEnabledFlag(false));
  } else if (event.data.type === 'CLEAR_DATA_CACHE') {
    event.waitUntil(caches.delete(DATA_CACHE));
  } else if (event.data.type === 'CLEAR_ALL_CACHES') {
    cacheEnabled = false;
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
  if (cacheEnabled === false) {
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
      (async () => {
        const enabled = await isCacheEnabledNow();
        if (!enabled) {
          return fetch(req).catch(
            async () => (await caches.match('/offline.html')) || Response.error(),
          );
        }
        try {
          const res = await fetch(req);
          if (res.ok && url.origin === self.location.origin) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        } catch {
          const cached = await caches.match(req);
          if (cached) return cached;
          if (url.origin === self.location.origin && !/\.[a-z0-9]+$/i.test(url.pathname)) {
            return (await caches.match('/index.html')) || (await caches.match('/offline.html'));
          }
          if (url.pathname === '/' || url.pathname === '/index.html') {
            return (await caches.match('/index.html')) || (await caches.match('/offline.html'));
          }
          return (await caches.match('/offline.html')) || Response.error();
        }
      })(),
    );
    return;
  }

  // Public Supabase REST reads: stale-while-revalidate with entry cap
  if (isPublicSupabaseRead(url)) {
    event.respondWith(
      (async () => {
        const enabled = await isCacheEnabledNow();
        if (!enabled) return fetch(req);
        const cache = await caches.open(DATA_CACHE);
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
      })(),
    );
    return;
  }

  // Images: cache-first with entry cap
  if (isImageRequest(req, url)) {
    event.respondWith(
      (async () => {
        const enabled = await isCacheEnabledNow();
        if (!enabled) return fetch(req);
        const cache = await caches.open(IMG_CACHE);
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
      })(),
    );
    return;
  }

  // Same-origin immutable fonts: cache-first
  if (url.origin === self.location.origin && url.pathname.startsWith('/fonts/')) {
    event.respondWith(
      (async () => {
        const enabled = await isCacheEnabledNow();
        if (!enabled) return fetch(req);
        const cached = await caches.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })(),
    );
    return;
  }

  // Same-origin hashed Vite bundles (/assets/*): cache-first, no background refetch
  if (url.origin === self.location.origin && isHashedAssetPath(url.pathname)) {
    event.respondWith(
      (async () => {
        const enabled = await isCacheEnabledNow();
        if (!enabled) return fetch(req);
        const cache = await caches.open(SHELL_CACHE);
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (isCacheableStaticResponse(url, res)) {
            cache.put(req, res.clone());
          }
          return res;
        } catch {
          return Response.error();
        }
      })(),
    );
    return;
  }

  // Same-origin static assets (CSS, JS, JSON): stale-while-revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const enabled = await isCacheEnabledNow();
        if (!enabled) return fetch(req);
        const cache = await caches.open(SHELL_CACHE);
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((res) => {
            if (isCacheableStaticResponse(url, res)) {
              cache.put(req, res.clone());
            }
            return res;
          })
          .catch(() => null);
        return cached || (await networkPromise) || Response.error();
      })(),
    );
  }
});

function safeNotificationPath(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\') &&
    !/[\x00-\x1f]/.test(value)
  ) {
    return value;
  }
  return '/notices';
}

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json() || {};
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim()
      : 'New Notice — Kashi Yuva Mahotsav 2027';
  const body = typeof payload.body === 'string' ? payload.body.trim() : '';
  const url = safeNotificationPath(payload.url);
  const tag =
    typeof payload.tag === 'string' && payload.tag.trim() ? payload.tag.trim() : 'kym-notice';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag,
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = safeNotificationPath(event.notification.data?.url);
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      for (const client of clients) {
        try {
          if (new URL(client.url).origin === self.location.origin) {
            if ('navigate' in client) {
              await client.navigate(targetUrl);
            }
            return client.focus();
          }
        } catch {
          // ignore malformed client url
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});

