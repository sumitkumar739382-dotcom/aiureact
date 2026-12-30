import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  clearChunkReloadGuard,
  isChunkLoadError,
  tryRecoverFromStaleChunk,
} from '../src/utils/chunkRecovery.ts';

function createMemoryCaches(initial = {}) {
  const store = new Map();
  for (const [cacheName, entries] of Object.entries(initial)) {
    const map = new Map();
    for (const [url, res] of Object.entries(entries)) {
      map.set(url, res);
    }
    store.set(cacheName, map);
  }

  const normalizeKey = (req) => {
    if (typeof req === 'string') return req;
    try {
      const u = new URL(req.url);
      return u.pathname + u.search;
    } catch {
      return String(req.url || req);
    }
  };

  const open = async (name) => {
    if (!store.has(name)) store.set(name, new Map());
    const map = store.get(name);
    return {
      match: async (req) => {
        const key = normalizeKey(req);
        const found = map.get(key) ?? map.get(typeof req === 'string' ? req : req.url);
        return found ? found.clone() : undefined;
      },
      put: async (req, res) => {
        map.set(normalizeKey(req), res.clone());
      },
      delete: async (req) => map.delete(normalizeKey(req)),
      keys: async () => [...map.keys()].map((k) => new Request(`https://youthfestbhu.vercel.app${k}`)),
    };
  };

  return {
    store,
    api: {
      open,
      has: async (name) => store.has(name),
      keys: async () => [...store.keys()],
      delete: async (name) => store.delete(name),
      match: async (req) => {
        const key = normalizeKey(req);
        for (const map of store.values()) {
          const found = map.get(key);
          if (found) return found.clone();
        }
        return undefined;
      },
    },
  };
}

function loadSwSandbox(swCode, { initialCaches = {}, fetchImpl } = {}) {
  const listeners = new Map();
  const { store, api: caches } = createMemoryCaches(initialCaches);
  const fetched = [];
  const defaultFetch = async (rawUrl) => {
    const u = typeof rawUrl === 'string' ? rawUrl : rawUrl.url;
    fetched.push(u);
    const pathname = u.startsWith('http') ? new URL(u).pathname : u;
    if (pathname.endsWith('.js')) {
      return new Response('export default 1;', {
        status: 200,
        headers: { 'Content-Type': 'application/javascript' },
      });
    }
    if (pathname.endsWith('.css')) {
      return new Response('body{}', {
        status: 200,
        headers: { 'Content-Type': 'text/css' },
      });
    }
    return new Response('ok', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });
  };

  const sandbox = {
    URL,
    Request,
    Response,
    Headers,
    Set,
    Map,
    Promise,
    caches,
    fetch: fetchImpl ? (req) => {
      fetched.push(typeof req === 'string' ? req : req.url);
      return fetchImpl(req);
    } : defaultFetch,
    self: {
      location: new URL('https://youthfestbhu.vercel.app/sw.js'),
      skipWaiting: () => {},
      clients: {
        claim: async () => {},
        matchAll: async () => [],
        openWindow: async () => null,
      },
      registration: {
        showNotification: async () => {},
      },
      addEventListener: (type, fn) => {
        listeners.set(type, fn);
      },
    },
  };

  vm.runInNewContext(swCode, sandbox);

  const dispatch = async (type, event = {}) => {
    const fn = listeners.get(type);
    assert.ok(fn, `SW listener missing for ${type}`);
    const waits = [];
    let responded = null;
    fn({
      ...event,
      waitUntil: (p) => waits.push(Promise.resolve(p)),
      respondWith: (p) => {
        responded = Promise.resolve(p);
      },
    });
    if (waits.length) await Promise.all(waits);
    return responded ? await responded : undefined;
  };

  return { store, fetched, dispatch };
}

describe('Service worker public route precaching & stale chunk recovery', () => {
  it('build manifest and dist/sw.js include all public route chunks and imports while excluding AdminPage', () => {
    const manifestPath = path.resolve('dist/sw-precache-manifest.json');
    const distSwPath = path.resolve('dist/sw.js');
    assert.ok(fs.existsSync(manifestPath), 'dist/sw-precache-manifest.json must be emitted by vite build');
    assert.ok(fs.existsSync(distSwPath), 'dist/sw.js must exist after vite build');

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.ok(Array.isArray(manifest.urls) && manifest.urls.length > 0);
    assert.match(manifest.buildId, /^[a-f0-9]{12}$/);

    const distAssets = fs.readdirSync('dist/assets').filter((f) => /\.(?:js|css)$/.test(f));
    const adminAssets = distAssets.filter((f) => /^AdminPage-.*\.js$/i.test(f));
    assert.ok(adminAssets.length > 0, 'Expected lazy AdminPage chunk in dist/assets');

    // Every manifest URL must exist in dist/ and none may be AdminPage
    for (const url of manifest.urls) {
      assert.doesNotMatch(url, /AdminPage-/i, `AdminPage must be excluded from precache: ${url}`);
      const onDisk = path.resolve('dist', url.replace(/^\//, ''));
      assert.ok(fs.existsSync(onDisk), `Precache manifest asset missing in dist: ${url}`);
    }

    // All public route chunks and entry assets in dist/assets must be included
    const expectedPublicPrefixes = [
      'index-',
      'HomePage-',
      'EventsPage-',
      'VenuesPage-',
      'NoticesPage-',
      'GalleryPage-',
      'LostFoundPage-',
      'AccommodationPage-',
      'HelpPage-',
      'InfoPages-',
      'SchedulePage-',
      'SettingsPage-',
      'UniversitiesPage-',
      'vendor-',
    ];
    for (const prefix of expectedPublicPrefixes) {
      const matching = distAssets.filter((f) => f.startsWith(prefix));
      assert.ok(matching.length > 0, `Expected dist/assets chunk with prefix ${prefix}`);
      for (const file of matching) {
        assert.ok(
          manifest.urls.includes(`/assets/${file}`),
          `Public build asset /assets/${file} must be in sw-precache-manifest.json`,
        );
      }
    }

    // No tiny standalone lucide-react or gallery micro-chunks remain in dist/assets
    const tinyChunks = distAssets.filter(
      (f) =>
        f.endsWith('.js') &&
        !f.startsWith('rolldown-runtime-') &&
        fs.statSync(path.join('dist/assets', f)).size < 1024,
    );
    assert.deepEqual(tinyChunks, [], `Unexpected tiny JS chunks under 1 KB: ${tinyChunks.join(', ')}`);

    // Verify dist/sw.js embeds the same buildId and URL list (and zero AdminPage entries)
    const distSw = fs.readFileSync(distSwPath, 'utf8');
    assert.ok(distSw.includes(`const BUILD_PRECACHE_ID = "${manifest.buildId}";`));
    const block = distSw.match(/const BUILD_PRECACHE_URLS = (\[[\s\S]*?\]);/);
    assert.ok(block, 'BUILD_PRECACHE_URLS must be injected into dist/sw.js');
    const embedded = JSON.parse(block[1]);
    assert.deepEqual(embedded, manifest.urls);
  });

  it('respects cache opt-out on install, message, and fetch, and clears caches cleanly', async () => {
    const distSw = fs.readFileSync('dist/sw.js', 'utf8');
    const { store, fetched, dispatch } = loadSwSandbox(distSw);

    // Fresh install with no prior opt-in caches nothing
    await dispatch('install');
    assert.equal(store.size, 0);
    assert.equal(fetched.length, 0);

    // Explicit opt-out caches nothing
    await dispatch('message', { data: { type: 'SET_CACHE_ENABLED', enabled: false } });
    const res = await dispatch('fetch', {
      request: new Request('https://youthfestbhu.vercel.app/assets/HomePage-test.js'),
    });
    assert.equal(res, undefined);
    assert.equal(store.size, 0);
    assert.equal(fetched.length, 0);
  });

  it('precaches all public build assets on opt-in, excludes AdminPage, blocks HTML poisoning, and serves unvisited routes offline', async () => {
    const manifest = JSON.parse(fs.readFileSync('dist/sw-precache-manifest.json', 'utf8'));
    const distSw = fs.readFileSync('dist/sw.js', 'utf8');
    const sampleChunk = manifest.urls.find((u) => u.includes('SchedulePage-'));
    assert.ok(sampleChunk);

    const poisonedUrl = manifest.urls.find((u) => u.includes('HelpPage-'));
    assert.ok(poisonedUrl);

    const adminChunkName = fs.readdirSync('dist/assets').find((f) => /^AdminPage-.*\.js$/i.test(f));
    assert.ok(adminChunkName);

    const { store, dispatch } = loadSwSandbox(distSw, {
      fetchImpl: async (rawUrl) => {
        const u = typeof rawUrl === 'string' ? rawUrl : rawUrl.url;
        const pathname = u.startsWith('http') ? new URL(u).pathname : u;
        if (pathname === poisonedUrl) {
          // Simulate host returning index.html fallback for a missing hashed chunk
          return new Response('<!doctype html><html></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
        if (pathname.endsWith('.js')) {
          return new Response(`/* ${pathname} */`, {
            status: 200,
            headers: { 'Content-Type': 'application/javascript' },
          });
        }
        if (pathname.endsWith('.css')) {
          return new Response('body{}', {
            status: 200,
            headers: { 'Content-Type': 'text/css' },
          });
        }
        return new Response('ok', { status: 200, headers: { 'Content-Type': 'text/html' } });
      },
    });

    await dispatch('message', { data: { type: 'SET_CACHE_ENABLED', enabled: true } });

    const shellCache = store.get('kym-2027-v41');
    assert.ok(shellCache, 'SHELL_CACHE should be created on opt-in');
    assert.ok(shellCache.has(sampleChunk), `Unvisited public chunk ${sampleChunk} must be precached`);
    assert.equal(shellCache.has(poisonedUrl), false, 'HTML response for a JS chunk must never be cached');
    assert.equal(shellCache.has(`/assets/${adminChunkName}`), false, 'AdminPage must never be cached');

    // Simulate a fresh SW wakeup while offline (no SET_CACHE_ENABLED message sent)
    const offlineInit = {};
    for (const [cacheName, entries] of store.entries()) {
      offlineInit[cacheName] = Object.fromEntries(entries.entries());
    }
    const woken = loadSwSandbox(distSw, {
      initialCaches: offlineInit,
      fetchImpl: async () => {
        throw new TypeError('Network offline');
      },
    });

    const cachedResp = await woken.dispatch('fetch', {
      request: new Request(`https://youthfestbhu.vercel.app${sampleChunk}`),
    });
    assert.ok(cachedResp);
    assert.equal(cachedResp.status, 200);
    assert.match(await cachedResp.text(), /SchedulePage-/);
    assert.equal(
      woken.fetched.length,
      0,
      'Hashed /assets/* cache hit must be served cache-first without background refetch',
    );

    // AdminPage requests are never intercepted by SW
    const adminResp = await woken.dispatch('fetch', {
      request: new Request(`https://youthfestbhu.vercel.app/assets/${adminChunkName}`),
    });
    assert.equal(adminResp, undefined);

    // Clearing caches removes everything
    await woken.dispatch('message', { data: { type: 'CLEAR_ALL_CACHES' } });
    assert.equal(woken.store.size, 0);
  });

  it('precaches new build chunks on install when a prior shell cache recorded offline opt-in, copying only unchanged hashed assets and fonts', async () => {
    const manifest = JSON.parse(fs.readFileSync('dist/sw-precache-manifest.json', 'utf8'));
    const distSw = fs.readFileSync('dist/sw.js', 'utf8');
    const unchangedChunk = manifest.urls.find((u) => u.includes('SchedulePage-'));
    const newChunk = manifest.urls.find((u) => u.includes('EventsPage-'));
    const fontUrl = '/fonts/plus-jakarta-sans-latin-400.woff2';
    assert.ok(unchangedChunk && newChunk);

    const { store, fetched, dispatch } = loadSwSandbox(distSw, {
      initialCaches: {
        'kym-2027-v40': {
          '/__kym_cache_enabled': new Response('1', { headers: { 'Content-Type': 'text/plain' } }),
          [unchangedChunk]: new Response('/* old-copied-chunk */', {
            headers: { 'Content-Type': 'application/javascript' },
          }),
          [fontUrl]: new Response('font-bytes', {
            headers: { 'Content-Type': 'font/woff2' },
          }),
          '/css/style.css': new Response('/* stale-unhashed-css */', {
            headers: { 'Content-Type': 'text/css' },
          }),
        },
      },
    });

    await dispatch('install');
    const nextShell = store.get('kym-2027-v41');
    assert.ok(nextShell, 'New shell cache must be populated during install for opted-in users');
    assert.ok(nextShell.has(newChunk), 'New hashed EventsPage chunk must be precached on update install');

    // Copied hashed chunk and font must not be re-downloaded
    assert.equal(fetched.some((u) => u.endsWith(unchangedChunk)), false, 'Unchanged hashed asset should be copied, not refetched');
    assert.equal(fetched.some((u) => u.endsWith(fontUrl)), false, 'Font should be copied, not refetched');
    assert.match(await nextShell.get(unchangedChunk).text(), /old-copied-chunk/);

    // Unhashed files must be refetched fresh on upgrade
    assert.equal(fetched.some((u) => u.endsWith('/css/style.css')), true, 'Unhashed CSS must be refetched on upgrade');
    assert.doesNotMatch(await nextShell.get('/css/style.css').text(), /stale-unhashed-css/);
  });

  it('excludes 512px icons and Devanagari fonts from precache and configures Vercel Cache-Control headers', () => {
    const sw = fs.readFileSync('public/sw.js', 'utf8');
    const precacheMatch = sw.match(/const PRECACHE_URLS = (\[[\s\S]*?\]);/);
    assert.ok(precacheMatch);
    assert.doesNotMatch(precacheMatch[1], /icon-512/);
    assert.doesNotMatch(precacheMatch[1], /noto-sans-devanagari-/);
    assert.ok(fs.existsSync('public/icons/icon-512.png'));
    assert.ok(fs.existsSync('public/css/fonts.css'));

    const vercel = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
    const findHeader = (source) =>
      vercel.headers.find((h) => h.source === source)?.headers.find((k) => k.key === 'Cache-Control')?.value;
    assert.equal(findHeader('/images/(.*)'), 'public, max-age=604800, stale-while-revalidate=2592000');
    assert.equal(findHeader('/icons/(.*)'), 'public, max-age=604800, stale-while-revalidate=2592000');
    assert.equal(findHeader('/favicon.ico'), 'public, max-age=604800, stale-while-revalidate=2592000');
    assert.match(findHeader('/sw.js') || '', /no-cache/);
    assert.match(findHeader('/index.html') || '', /no-cache/);
  });

  it('detects stale dynamic import errors and reloads at most once per cooldown when online', () => {
    assert.equal(
      isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://youthfestbhu.vercel.app/assets/EventsPage-old.js')),
      true,
    );
    assert.equal(isChunkLoadError(new TypeError('error loading dynamically imported module')), true);
    assert.equal(isChunkLoadError(new TypeError('Importing a module script failed.')), true);
    assert.equal(isChunkLoadError(new Error('Unable to preload CSS for /assets/index-old.css')), true);
    assert.equal(isChunkLoadError(new Error('Cannot read properties of undefined')), false);

    const mem = new Map();
    let reloadCount = 0;
    const prevWindow = globalThis.window;
    const prevNavigator = globalThis.navigator;

    const setNavigator = (onLine) => {
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { onLine },
      });
    };

    try {
      globalThis.window = {
        sessionStorage: {
          getItem: (k) => mem.get(k) ?? null,
          setItem: (k, v) => mem.set(k, v),
          removeItem: (k) => mem.delete(k),
        },
        location: {
          reload: () => {
            reloadCount += 1;
          },
        },
      };

      // Offline: never auto-reload
      setNavigator(false);
      assert.equal(tryRecoverFromStaleChunk(1000), false);
      assert.equal(reloadCount, 0);

      // Online: reloads once, blocks repeat inside 30s cooldown, allows after cooldown
      setNavigator(true);
      assert.equal(tryRecoverFromStaleChunk(10_000), true);
      assert.equal(reloadCount, 1);
      assert.equal(tryRecoverFromStaleChunk(20_000), false);
      assert.equal(reloadCount, 1);
      assert.equal(tryRecoverFromStaleChunk(50_000), true);
      assert.equal(reloadCount, 2);

      // Manual clear allows immediate reload
      clearChunkReloadGuard();
      assert.equal(tryRecoverFromStaleChunk(50_100), true);
      assert.equal(reloadCount, 3);
    } finally {
      globalThis.window = prevWindow;
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: prevNavigator,
      });
    }
  });

  it('uses a single full-screen body::before background layer with body::after disabled', () => {
    const css = fs.readFileSync('src/styles/style.css', 'utf8');
    assert.match(css, /body::after\s*\{\s*content:\s*none;\s*\}/);
    assert.match(css, /body::before\s*\{[\s\S]*?inset:\s*0;[\s\S]*?width:\s*auto;[\s\S]*?height:\s*auto;/);
  });
});
