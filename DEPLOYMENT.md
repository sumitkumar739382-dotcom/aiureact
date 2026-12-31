# Kashi Yuva Mahotsav 2027 — Deployment Guide (Cloudflare & Supabase)

This repository is a **Vite + React static SPA** with a PWA service worker. `npm run build` outputs the production bundle to `dist/`, including Cloudflare's `dist/_headers` and `dist/_redirects` copied from `public/`.

> **Note:** `vercel.json` is kept in the repository for compatibility and existing tests, while Cloudflare uses `wrangler.jsonc`, `public/_headers`, and `public/_redirects`.

## 1. Environment Variables (Public Client Keys Only)

Set these build-time variables in **Cloudflare Dashboard → Build / Environment Variables** (same names as `.env.example`):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (public anon/publishable key **only** — never `service_role`)
- `VITE_TURNSTILE_SITE_KEY`
- `VITE_DRIVE_UPLOAD_URL` (optional Google Apps Script `/exec` URL)
- `VITE_VAPID_PUBLIC_KEY` (optional public Web Push VAPID key — never `VAPID_PRIVATE_KEY`)

## 2. Option A — Deploy via Cloudflare Workers (Static Assets)

Uses `wrangler.jsonc` (`assets.directory = "./dist"`, `not_found_handling = "single-page-application"`).

1. Connect this repository in **Cloudflare Dashboard → Workers & Pages → Create → Workers** (or deploy via CLI):
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
2. CLI deploy:
   ```bash
   npx wrangler login
   npm run deploy:cf
   ```

## 3. Option B — Deploy via Cloudflare Pages

Uses `dist/_headers` (security headers, strict CSP, cache rules) and `dist/_redirects` (`/* /index.html 200` SPA fallback).

1. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
2. CLI deploy:
   ```bash
   npx wrangler login
   npm run deploy:cf:pages
   ```

## 4. Required Updates After Getting Your Cloudflare URL

Once Cloudflare assigns your `*.workers.dev`, `*.pages.dev`, or custom domain:

1. **Supabase Edge Function CORS (`ALLOWED_ORIGINS`)**: Update the `ALLOWED_ORIGINS` secret in Supabase (comma-separated) to include your Cloudflare origin. All Edge Functions (`submit-lost-found`, `submit-help-query`, `send-notice-push`, `get-vercel-analytics`) default to `https://youthfestbhu.vercel.app` when unset.
2. **Supabase Auth URL Configuration**: Add your Cloudflare production and preview URLs under **Authentication → URL Configuration → Redirect URLs** (and update **Site URL** when switching primary domain).
3. **Cloudflare Turnstile**: Add your Cloudflare domain (and preview domain if testing forms there) to the Turnstile widget's allowed hostnames.
4. **Canonical / SEO URLs (optional when retiring Vercel)**: `index.html`, `public/privacy.html`, `public/404.html`, `public/offline.html`, `public/robots.txt`, and `public/sitemap.xml` still point to `https://youthfestbhu.vercel.app`. Update them once your final Cloudflare custom domain is live.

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
