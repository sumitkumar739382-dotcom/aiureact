# Operations Runbook — Kashi Yuva Mahotsav 2027

This runbook documents environments, configuration, deployments, rollbacks, Supabase backup/restore, key rotation, and incident response for the Vite + React SPA (`https://youthfest.bhu.ac.in`).

## 1. Environments

| Environment | URL / Host | Branch | Purpose |
| --- | --- | --- | --- |
| Local | `http://localhost:3000` (Vite dev server) | any | Development, offline SW testing, unit tests |
| Staging | Cloudflare / Vercel Preview URLs | PR / feature branches | Pre-production review |
| Production | `https://youthfest.bhu.ac.in` | `main` | Public festival website |

## 2. Configuration (`VITE_*` Environment Variables)

This is a **Vite + React** application (`npm run build`, output directory `dist/`). Public client settings are injected at build time from environment variables (see `.env.example`):

- `VITE_SUPABASE_URL` — Public Supabase project URL (`https://<ref>.supabase.co`).
- `VITE_SUPABASE_ANON_KEY` — Public anon/publishable key (protected by Row Level Security).
- `VITE_TURNSTILE_SITE_KEY` — Public Cloudflare Turnstile site key for form protection.
- `VITE_DRIVE_UPLOAD_URL` — Optional deployed Google Apps Script Web App URL (empty string disables Gallery upload & Lost & Found Drive uploads).
- `VITE_VAPID_PUBLIC_KEY` — Optional public Web Push VAPID key (never `VAPID_PRIVATE_KEY`).

**Security rule:** Never place a Supabase `service_role` key, database password, `VAPID_PRIVATE_KEY`, `TURNSTILE_SECRET_KEY`, or any private API secret in `VITE_*` variables or any repository file. See [DEPLOYMENT.md](../DEPLOYMENT.md) for deployment setup and verification.

## 3. Deployment & Rollback

### Deploy
1. Run checks locally:
   - `npm run lint`
   - `npm test`
   - `npm run build` (outputs to `dist/`)
2. Push to a feature branch first to verify on a Preview deployment.
3. Merge/push to `main` to deploy to **Production**:
   - **Cloudflare Workers (recommended):** Uses `wrangler.jsonc` (`assets.directory = "./dist"`, `not_found_handling = "single-page-application"`). Build command: `npm run build`; deploy command: `npx wrangler deploy` (or `npm run deploy:cf`). Note that Cloudflare Pages is unsupported for deep links because `public/_redirects` is intentionally not used.
   - **Vercel (optional compatibility):** Framework preset `Vite`, build command `npm run build`, output directory `dist`, config in `vercel.json`.

### Rollback
1. Open the hosting dashboard (**Cloudflare Workers → Deployments** or **Vercel → Deployments**).
2. Locate the last known-good production deployment and promote/roll back to it.
3. If the issue involved cached static assets, bump `SHELL_CACHE` in `public/sw.js` (currently `kym-2027-v45`) in a follow-up commit and rebuild so returning browsers pick up the updated shell immediately.

## 4. Supabase Backups & Restore

1. Enable **Point-in-Time Recovery (PITR)** or **Daily Backups** in Supabase Dashboard → **Database → Backups**.
2. Before major schema or bulk event updates, export a manual SQL snapshot via `supabase db dump` or Dashboard SQL backup.
3. **Restore:** Use Supabase Dashboard → **Database → Backups → Restore**, verify Row Level Security policies from `supabase/setup_all.sql`, and test public read endpoints (`/rest/v1/events`, `/rest/v1/notices`, `/rest/v1/venues`) plus staff sign-in.

## 5. Key Rotation

### Supabase Anon Key / JWT Secret
1. Generate the replacement key in Supabase Dashboard → **Project Settings → API**.
2. Update `VITE_SUPABASE_ANON_KEY` in your hosting build environment variables, trigger a fresh build (`npm run build`), verify on Preview, and deploy to Production.
3. Bump `SHELL_CACHE` in `public/sw.js` (currently `kym-2027-v45`) so offline/installed PWAs update cleanly.
4. Confirm old tokens are rejected and staff can sign in again.

### Google Apps Script URL
1. Deploy a new version of the Apps Script Web App if the endpoint or permissions change.
2. Update `drive_upload_url` in Supabase `app_config` (via Admin → Contacts) and/or `VITE_DRIVE_UPLOAD_URL` in build environment variables (then rebuild and redeploy).

### Compromised Staff Account
1. In Admin → **Staff**, click **Disable** immediately (or delete via `delete_staff_account`).
2. Reset the password using **Reset** (8+ chars, at least one letter and one digit).
3. Review Admin → **Audit Log** for unauthorized changes and revert if needed.

## 6. Incident Response Checklist

1. **Assess impact:** Confirm whether the issue affects public reads, staff admin, Google Drive gallery/Lost & Found, or static hosting.
2. **Verify fallback behavior:** If offline, confirm the offline banner appears with bundled data. If online and Supabase is unconfigured or unreachable, confirm schedule/notice pages accurately report bundled data (never claiming the user is offline).
3. **Mitigate quickly:**
   - Hosting/JS regression → Roll back in Cloudflare Workers / Vercel immediately.
   - Data error → Correct via Admin panel or restore from Supabase backup.
   - Security/account abuse → Disable affected staff account, rotate keys if leaked, check `audit_log`.
4. **Verify headers & CSP:** Confirm `public/_headers` (Cloudflare) and `vercel.json` (Vercel) still serve strict CSP, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`.
5. **Communicate:** Post a pinned notice in Admin → **Notices** if schedule or service availability is affected.
6. **Post-incident note:** Record root cause, fix commit, and prevention steps.
