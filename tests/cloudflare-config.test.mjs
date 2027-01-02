import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function parseCloudflareHeaders(raw) {
  const blocks = new Map();
  let currentPath = null;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (/^\S/.test(line)) {
      currentPath = line.trim();
      if (!blocks.has(currentPath)) blocks.set(currentPath, new Map());
    } else if (currentPath) {
      const idx = line.indexOf(':');
      assert.ok(idx > 0, `Invalid header line in public/_headers: ${line}`);
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim();
      blocks.get(currentPath).set(key, val);
    }
  }
  return blocks;
}

describe('Cloudflare deployment configuration', () => {
  it('configures wrangler.jsonc for Vite SPA static assets in ./dist', () => {
    const cfg = JSON.parse(fs.readFileSync('wrangler.jsonc', 'utf8'));
    assert.ok(cfg.name && typeof cfg.name === 'string');
    assert.match(cfg.compatibility_date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(cfg.assets?.directory, './dist');
    assert.equal(cfg.assets?.not_found_handling, 'single-page-application');
    assert.equal(cfg.pages_build_output_dir, undefined, 'Do not mix Pages config with Workers Static Assets');
  });

  it('keeps public/_headers security headers, strict CSP, and cache rules aligned with vercel.json', () => {
    const vercel = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
    const cfHeaders = parseCloudflareHeaders(fs.readFileSync('public/_headers', 'utf8'));

    const vercelRoot = vercel.headers.find((h) => h.source === '/(.*)');
    const cfRoot = cfHeaders.get('/*');
    assert.ok(vercelRoot && cfRoot, 'Root header rules must exist in both vercel.json and public/_headers');

    for (const { key, value } of vercelRoot.headers) {
      assert.equal(cfRoot.get(key), value, `Header mismatch for ${key} on /*`);
    }

    const csp = cfRoot.get('Content-Security-Policy') || '';
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
    assert.match(csp, /https:\/\/challenges\.cloudflare\.com/);
    assert.match(csp, /https:\/\/www\.youtube-nocookie\.com/);

    assert.equal(cfHeaders.get('/sw.js')?.get('Cache-Control'), 'no-cache');
    assert.equal(cfHeaders.get('/manifest.webmanifest')?.get('Cache-Control'), 'no-cache');
    assert.equal(
      cfHeaders.get('/manifest.webmanifest')?.get('Content-Type'),
      'application/manifest+json; charset=utf-8',
    );
    assert.equal(cfHeaders.get('/index.html')?.get('Cache-Control'), 'no-cache, must-revalidate');
    assert.equal(cfHeaders.get('/css/*')?.get('Cache-Control'), 'public, max-age=86400, stale-while-revalidate=604800');
    assert.equal(cfHeaders.get('/fonts/*')?.get('Cache-Control'), 'public, max-age=31536000, immutable');
    assert.equal(cfHeaders.get('/assets/*')?.get('Cache-Control'), 'public, max-age=31536000, immutable');
    assert.equal(cfHeaders.get('/images/*')?.get('Cache-Control'), 'public, max-age=604800, stale-while-revalidate=2592000');
    assert.equal(cfHeaders.get('/icons/*')?.get('Cache-Control'), 'public, max-age=604800, stale-while-revalidate=2592000');
    assert.equal(cfHeaders.get('/favicon.ico')?.get('Cache-Control'), 'public, max-age=604800, stale-while-revalidate=2592000');
    for (const p of ['/offline.html', '/404.html', '/privacy.html']) {
      assert.equal(cfHeaders.get(p)?.get('Cache-Control'), 'public, max-age=3600, stale-while-revalidate=86400');
    }
    assert.equal(cfHeaders.get('/developers')?.get('X-Robots-Tag'), 'noindex');
  });

  it('uses wrangler.jsonc single-page-application handling without _redirects and copies _headers to dist/', () => {
    const cfg = JSON.parse(fs.readFileSync('wrangler.jsonc', 'utf8'));
    assert.equal(cfg.assets?.not_found_handling, 'single-page-application');
    assert.equal(fs.existsSync('public/_redirects'), false, 'public/_redirects must not exist');
    assert.equal(fs.existsSync('dist/_redirects'), false, 'dist/_redirects must not exist');

    assert.ok(fs.existsSync('dist/_headers'), 'dist/_headers must exist after build');
    assert.equal(
      fs.readFileSync('dist/_headers', 'utf8'),
      fs.readFileSync('public/_headers', 'utf8'),
    );
  });
});
