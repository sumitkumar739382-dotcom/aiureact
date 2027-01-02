# Kashi Yuva Mahotsav 2027

Official web app and Progressive Web App (PWA) for **Kashi Yuva Mahotsav 2027** — AIU's 40th Inter-University North Central Zone Youth Festival (UNIFEST), hosted by **Banaras Hindu University (BHU), Varanasi** (6–10 January 2027).

## Features

- **Home & Live Updates** — Official festival banner, Daily Bites / YouTube live stream banner, Festival Spirit gallery carousel, live "Performing now" stage updates, festival contacts, emergency numbers, and quick-access Explore cards (with hover-reveal illustrations on desktop).
- **Events & Schedule** — Browse competitions across Music, Dance, Theatre, Literary, and Fine Arts with Day, Category, and Venue filters, detailed rules, and a saved personal schedule with 30-minute event reminders.
- **Venues & Campus Navigation** — Details, schedules, and Google Maps embeds/directions for all official festival venues across BHU.
- **Notices & Web Push** — Real-time festival announcements with unread badges, service worker push notifications, and offline notice caching.
- **Accommodation, Gallery & Lost & Found** — Host hostel directory, daily photo gallery, and Lost & Found reporting/claiming protected by Cloudflare Turnstile.
- **Festival Info & Directory** — Participating universities list, organising and venue committees, official messages, rules & eligibility guidelines, about AIU & BHU, privacy policy, and developer credits.
- **Help, Bug Reports & Settings** — Help query form, emergency helplines, bug reporting modal, light/dark theme toggle, offline cache controls, and cookie/storage preferences.
- **Authorised Staff Portal** — Role-gated admin panel for managing notices, Daily Bites, live performance status, YouTube live stream, contacts, gallery uploads, and Lost & Found entries.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide icons
- **Backend & Storage:** Supabase (PostgreSQL with Row-Level Security, Auth, Edge Functions), optional Google Apps Script for Drive uploads
- **Security & Spam Protection:** Cloudflare Turnstile, strict Content Security Policy (CSP), rate-limited Edge Functions, zero inline `style={{}}` props
- **PWA & Hosting:** Custom service worker (`public/sw.js`) with precached public routes, Cloudflare Workers / Pages (`wrangler.jsonc`, `public/_headers`, `public/_redirects`), plus `vercel.json` compatibility

## Project Structure

```text
.
├── src/
│   ├── components/       # Shared UI, layout, modals, carousels, consent & sync panels
│   ├── context/          # App state, routing, preferences, auth context
│   ├── data/             # Static festival data, messages, universities
│   ├── i18n/             # UI strings and formatting helpers
│   ├── pages/            # Route pages (Home, Events, Venues, Gallery, Admin, etc.)
│   ├── services/         # Supabase API client and error handling
│   ├── styles/style.css  # Single authoritative stylesheet (synced to public/css/style.css)
│   └── utils/            # Helpers, URL/phone sanitisation, polling, consent
├── public/               # Static assets, service worker, manifest, HTML fallback pages, headers
├── supabase/
│   └── functions/        # Edge Functions (send-notice-push, send-event-reminders, submit-*)
├── tests/                # Node test runner suite (*.test.mjs)
├── scripts/              # Helper scripts (including Google Drive gallery Apps Script)
├── docs/RUNBOOK.md       # Operational runbook
├── DEPLOYMENT.md         # Cloudflare & Supabase deployment guide
└── SECURITY.md           # Security policy and checklist
```

## Getting Started

### Prerequisites

- Node.js 20+ (or compatible runtime) and `npm`

### Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your public client keys (see [Environment Variables](#environment-variables)).
3. Start the development server (runs on port `3000`):
   ```bash
   npm run dev
   ```

> `vite.config.ts` automatically syncs `src/styles/style.css` to `public/css/style.css` for standalone HTML fallback pages and service worker precaching.

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on `http://0.0.0.0:3000` |
| `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |
| `npm run build` | Build production static bundle to `dist/` and stamp `dist/sw.js` |
| `npm run preview` | Preview the built `dist/` bundle locally |
| `npm test` | Run all unit and integration checks (`node --import tsx --test tests/*.test.mjs`) |
| `npm run deploy:cf` | Build and deploy via Cloudflare Workers (`wrangler deploy`) |
| `npm run deploy:cf:pages` | Build and deploy via Cloudflare Pages (`wrangler pages deploy dist`) |

## Environment Variables

Only **public** browser-safe variables belong in `.env` / build-time hosting settings (see `.env.example`):

- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — Public anon/publishable key only (never `service_role`)
- `VITE_TURNSTILE_SITE_KEY` — Public Cloudflare Turnstile site key
- `VITE_DRIVE_UPLOAD_URL` — Optional Google Apps Script `/exec` endpoint
- `VITE_VAPID_PUBLIC_KEY` — Optional public Web Push VAPID key (keep `VAPID_PRIVATE_KEY` in Supabase secrets)

Private secrets (`service_role`, Turnstile secret, `VAPID_PRIVATE_KEY`, `ALLOWED_ORIGINS`) must stay strictly in Supabase Edge Function secrets.

## Documentation

- [`DEPLOYMENT.md`](DEPLOYMENT.md) — Cloudflare Workers/Pages and Supabase deployment steps
- [`SECURITY.md`](SECURITY.md) — Vulnerability reporting and security checklist
- [`docs/RUNBOOK.md`](docs/RUNBOOK.md) — Operational runbook

## Contact

Office of the Dean of Students, Banaras Hindu University, Varanasi  
Email: [youthfest@bhu.ac.in](mailto:youthfest@bhu.ac.in)
