# Kashi Yuva Mahotsav 2027 — Deployment Guide (Cloudflare & Supabase)

This repository is a **Vite + React static SPA** with a PWA service worker. `npm run build` outputs the production bundle to `dist/`, including Cloudflare's `dist/_headers` copied from `public/`.

> **Note:** `vercel.json` is kept in the repository for compatibility and existing tests, while Cloudflare Workers uses `wrangler.jsonc` and `public/_headers`. `public/_redirects` is intentionally not included.

## 1. Environment Variables (Public Client Keys Only)

Set these build-time variables in **Cloudflare Dashboard → Build / Environment Variables** (same names as `.env.example`):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (public anon/publishable key **only** — never `service_role`)
- `VITE_TURNSTILE_SITE_KEY`
- `VITE_DRIVE_UPLOAD_URL` (optional Google Apps Script `/exec` URL)
- `VITE_VAPID_PUBLIC_KEY` (optional public Web Push VAPID key — never `VAPID_PRIVATE_KEY`)

## 2. Option A — Deploy via Cloudflare Workers (Recommended)

Uses `wrangler.jsonc` (`assets.directory = "./dist"`, `not_found_handling = "single-page-application"`) so deep links (such as `/events`, `/venues`, `/admin`) resolve cleanly to `index.html`.

1. Connect this repository in **Cloudflare Dashboard → Workers & Pages → Create → Workers** (or deploy via CLI):
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
2. CLI deploy:
   ```bash
   npx wrangler login
   npm run deploy:cf
   ```

## 3. Option B — Cloudflare Pages (Unsupported for deep links)

> **Unsupported for deep links — use Option A (Cloudflare Workers) instead.** This repository intentionally does **not** include `public/_redirects` (required for Pages SPA fallback rules). Deploying `dist/` to Cloudflare Pages will return `404` on direct loads or refreshes of clean client routes (e.g. `/events`, `/venues`, `/admin`).

Only the `dist/_headers` security/cache rules are present; do **not** add `public/_redirects` when using Workers Static Assets.

## 4. Required Updates After Getting Your Cloudflare URL

Once Cloudflare assigns your `*.workers.dev`, `*.pages.dev`, or custom domain:

1. **Supabase Edge Function CORS (`ALLOWED_ORIGINS`)**: Update the `ALLOWED_ORIGINS` secret in Supabase (comma-separated) to include your Cloudflare origin. All Edge Functions (`submit-lost-found`, `submit-help-query`, `send-notice-push`, `get-vercel-analytics`) default to `https://youthfest.bhu.ac.in` when unset.
2. **Supabase Auth URL Configuration**: Add your Cloudflare production and preview URLs under **Authentication → URL Configuration → Redirect URLs** (and update **Site URL** when switching primary domain).
3. **Cloudflare Turnstile**: Add your Cloudflare domain (and preview domain if testing forms there) to the Turnstile widget's allowed hostnames.
4. **Canonical / SEO URLs (optional when retiring Vercel)**: `index.html`, `public/privacy.html`, `public/404.html`, `public/offline.html`, `public/robots.txt`, and `public/sitemap.xml` still point to `https://youthfest.bhu.ac.in`. Update them once your final Cloudflare custom domain is live.

## 5. Verification Checklist

1. Run local checks:
   ```bash
   npm run lint
   npm run build
   npm test
   ```
2. Verify clean SPA routes return HTTP `200`: `/`, `/events`, `/venues`, `/committee`, `/notices`, `/settings`, `/help`, `/admin`.
3. Confirm `/sw.js` and `/index.html` serve `Cache-Control: no-cache` and `/assets/*` + `/fonts/*` serve `public, max-age=31536000, immutable`.
4. Test Lost & Found and Help Query forms on the live Cloudflare domain to confirm Turnstile and Supabase Edge Function CORS both succeed.
