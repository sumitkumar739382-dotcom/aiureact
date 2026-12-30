import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isStrongStaffPassword } from '../src/utils/helpers.ts';
import {
  combineApprovedGalleryItems,
  selectFestivalSpiritPhotos,
} from '../src/utils/gallery.ts';

describe('Launch audit hardening (React/TypeScript app)', () => {
  it('migration 0012 hardens default privileges, adds atomic rate-limit RPC, and auto-stamps updates', () => {
    const sql = fs.readFileSync('supabase/migrations/0012_audit_hardening.sql', 'utf8');
    assert.match(sql, /alter default privileges in schema public revoke select on tables from anon/i);
    assert.match(sql, /alter default privileges in schema public revoke insert, update, delete on tables from authenticated/i);
    assert.match(sql, /create or replace function public\.check_lost_found_rate_limit/i);
    assert.match(sql, /pg_advisory_xact_lock\(hashtext\(p_ip_hash\)\)/i);
    assert.match(sql, /revoke all on function public\.check_lost_found_rate_limit\(text, int, int\) from public, anon, authenticated/i);
    assert.match(sql, /grant execute on function public\.check_lost_found_rate_limit\(text, int, int\) to service_role/i);
    assert.match(sql, /create trigger trg_touch_lost_found_updated/i);
  });

  it('setup_all.sql includes migrations 0010_security_grants, 0011, 0012, and 0013', () => {
    const setup = fs.readFileSync('supabase/setup_all.sql', 'utf8');
    assert.match(setup, /revoke select on table public\.audit_log from anon/i);
    assert.match(setup, /staff_single_volunteer/i);
    assert.match(setup, /lost_found_items/i);
    assert.match(setup, /check_lost_found_rate_limit/i);
    assert.match(setup, /0013_password_min_8\.sql/);
  });

  it('migration 0014 restricts live performance writes and RPCs to super_admin and tech_volunteer', () => {
    const sql = fs.readFileSync('supabase/migrations/0014_live_performance_status.sql', 'utf8');
    assert.match(sql, /tech_volunteer/i);
    assert.match(sql, /super_admin/i);
    assert.match(sql, /set_team_status/i);
    assert.match(sql, /start_next_team/i);
    assert.match(sql, /reorder_performances/i);
  });

  it('Edge Function enforces Content-Length cap, nosniff, safe storage paths, atomic RPC, and isolated GET/POST rate limits', () => {
    const fn = fs.readFileSync('supabase/functions/submit-lost-found/index.ts', 'utf8');
    assert.match(fn, /MAX_MULTIPART_BYTES\s*=\s*4\s*\*\s*1024\s*\*\s*1024/);
    assert.match(fn, /'X-Content-Type-Options':\s*'nosniff'/);
    assert.match(fn, /function isSafeStoragePath/);
    assert.match(fn, /function encodeStoragePath/);
    assert.match(fn, /check_lost_found_rate_limit/);
    assert.match(fn, /!recordRes\.ok/);
    assert.match(fn, /post\|\$\{ip\}\|\$\{rateSalt\}/);
    assert.match(fn, /get\|\$\{getIp\}\|\$\{getSalt\}/);
  });

  it('vercel.json includes HSTS and strict CSP without unsafe-inline or unsafe-eval', () => {
    const cfg = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
    const headers = cfg.headers[0].headers;
    const hsts = headers.find((h) => h.key === 'Strict-Transport-Security')?.value || '';
    const csp = headers.find((h) => h.key === 'Content-Security-Policy')?.value || '';
    assert.match(hsts, /max-age=31536000/);
    assert.match(hsts, /includeSubDomains/);
    assert.match(csp, /object-src 'none'/);
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  });

  it('public/privacy.html and public/robots.txt are properly configured', () => {
    const html = fs.readFileSync('public/privacy.html', 'utf8');
    assert.doesNotMatch(html, /\[number of days\]/i);
    assert.match(html, /Supabase/);
    assert.match(html, /Turnstile/);

    const robots = fs.readFileSync('public/robots.txt', 'utf8');
    assert.match(robots, /Disallow:\s*\/admin/);
    assert.match(robots, /Disallow:\s*\/staff-login/);
    assert.match(robots, /Sitemap:\s*https:\/\/youthfestbhu\.vercel\.app\/sitemap\.xml/);
  });

  it('src/services/api.ts applies session migration, refresh mutex, crypto.randomUUID, slash guard, mapsUrl validation, and orphan cleanup', () => {
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    assert.doesNotMatch(api, /export\s+async\s+function\s+submitLostFound\s*\(/);
    assert.match(api, /deleteStorageObject\(token,\s*'gallery',\s*storagePath\)/);
    assert.match(api, /localStorage\.removeItem\(SESSION_KEY\)/);
    assert.match(api, /let refreshInFlight:\s*Promise<string>\s*\|\s*null\s*=\s*null/);
    assert.match(api, /crypto\.randomUUID/);
    assert.match(api, /rel\.startsWith\('\/'\)\s*\?\s*''\s*:\s*'\/'/);
    assert.match(api, /const checked = safeHttpsUrl\(rawMaps\)/);
  });

  it('uses reusable ConfirmDialog without window.confirm across admin components', () => {
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');
    const liveTab = fs.readFileSync('src/components/AdminLiveStatusTab.tsx', 'utf8');
    assert.match(admin, /import\s*\{\s*ConfirmDialog\s*\}\s*from\s*'\.\.\/components\/ConfirmDialog'/);
    assert.match(liveTab, /import\s*\{\s*ConfirmDialog\s*\}\s*from\s*'\.\/ConfirmDialog'/);
    assert.doesNotMatch(admin, /window\.confirm/);
    assert.doesNotMatch(liveTab, /window\.confirm/);
  });

  it('keeps zero Add to Calendar / .ics code, lazy-loads AdminPage, and anchors canonical URLs to youthfestbhu.vercel.app', () => {
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    assert.match(app, /React\.lazy|lazy\(/);
    assert.match(app, /https:\/\/youthfestbhu\.vercel\.app/);
    const srcFiles = [
      'src/App.tsx',
      'src/pages/EventsPage.tsx',
      'src/pages/SettingsPage.tsx',
      'src/i18n/strings.ts',
      'src/utils/helpers.ts',
    ];
    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(content, /Add to Calendar|\.ics\b|downloadIcs|buildIcs/i, `${file} should not reference .ics/Add to Calendar`);
    }
  });

  it('keeps src/styles/style.css and public/css/style.css byte-for-byte synced', () => {
    const srcCss = fs.readFileSync('src/styles/style.css');
    const pubCss = fs.readFileSync('public/css/style.css');
    assert.equal(Buffer.compare(srcCss, pubCss), 0);
  });

  it('all service worker precache URLs exist under public/ and cache version is v41', () => {
    const sw = fs.readFileSync('public/sw.js', 'utf8');
    assert.match(sw, /const SHELL_CACHE = 'kym-2027-v41';/);
    const block = sw.match(/const PRECACHE_URLS = \[([\s\S]*?)\];/);
    assert.ok(block, 'PRECACHE_URLS array must exist in public/sw.js');
    const urls = [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    assert.ok(urls.length > 0);
    for (const u of urls) {
      if (u === '/') continue;
      const diskPath = u === '/index.html' ? 'index.html' : `public/${u.replace(/^\//, '')}`;
      assert.ok(fs.existsSync(diskPath), `Precache URL missing on disk: ${diskPath}`);
    }
  });

  it('enforces 8-character minimum staff passwords, Dean of Students copyright, and removes My Contingent from SettingsPage and privacy copy', () => {
    assert.equal(isStrongStaffPassword('Abcd1234'), true);
    assert.equal(isStrongStaffPassword('Abcd1234567890'), true);
    assert.equal(isStrongStaffPassword('Abcd123'), false);
    assert.equal(isStrongStaffPassword('abcdefgh'), false);
    assert.equal(isStrongStaffPassword('12345678'), false);
    assert.equal(isStrongStaffPassword(''), false);

    const mig13 = fs.readFileSync('supabase/migrations/0013_password_min_8.sql', 'utf8');
    assert.match(mig13, /length\(coalesce\(p_password, ''\)\) < 8/);
    assert.match(mig13, /length\(coalesce\(p_new_password, ''\)\) < 8/);

    const layout = fs.readFileSync('src/components/Layout.tsx', 'utf8');
    assert.match(layout, /© 2027 Office of the Dean of Students, Banaras Hindu University/);

    const settings = fs.readFileSync('src/pages/SettingsPage.tsx', 'utf8');
    const strings = fs.readFileSync('src/i18n/strings.ts', 'utf8');
    const privacy = fs.readFileSync('public/privacy.html', 'utf8');
    const info = fs.readFileSync('src/pages/InfoPages.tsx', 'utf8');
    const consent = fs.readFileSync('src/components/ConsentBanner.tsx', 'utf8');
    const ctx = fs.readFileSync('src/context/AppContext.tsx', 'utf8');

    assert.doesNotMatch(settings, /contingent_setting|setMyContingentId|myContingent|contingentSearch/i);
    assert.doesNotMatch(ctx, /setMyContingentId|myContingentId/);
    assert.doesNotMatch(strings, /contingent_setting|my_contingent_active/);
    assert.doesNotMatch(privacy, /selected contingent/i);
    assert.doesNotMatch(info, /selected contingent/i);
    assert.doesNotMatch(consent, /selected contingent|कॉन्टिनजेंट/i);

    assert.match(settings, /s\.no_saved_events/);
    assert.match(settings, /s\.browse_events/);
    assert.match(strings, /No events saved yet\. Tap the bookmark on any event to add it\./);
    assert.match(strings, /browse_events:\s*'Browse Events'/);
    assert.match(strings, /settings_banner_sub:\s*'Manage your saved schedule and app installation\.'/);
  });

  it('keeps zero inline style props across src/ for strict CSP compliance', () => {
    const scanDir = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = `${dir}/${entry.name}`;
        if (entry.isDirectory()) scanDir(full);
        else if (/\.(ts|tsx)$/.test(entry.name)) {
          const text = fs.readFileSync(full, 'utf8');
          assert.doesNotMatch(text, /\bstyle=\{\{/, `Inline style prop found in ${full}`);
        }
      }
    };
    scanDir('src');
  });

  it('persists saved events as strictly necessary and never deletes them when clearing optional caches', () => {
    const ctx = fs.readFileSync('src/context/AppContext.tsx', 'utf8');
    const consentStorage = fs.readFileSync('src/services/storageConsent.ts', 'utf8');
    const banner = fs.readFileSync('src/components/ConsentBanner.tsx', 'utf8');
    const info = fs.readFileSync('src/pages/InfoPages.tsx', 'utf8');
    const privacy = fs.readFileSync('public/privacy.html', 'utf8');

    assert.match(ctx, /const SAVED_EVENTS_KEY = 'kym_2027_saved_events';/);
    assert.match(ctx, /writeSavedEvents\(next\.savedEventIds\)/);
    assert.doesNotMatch(consentStorage, /kym_2027_saved_events/);
    assert.match(banner, /Required for your saved events \("My Schedule"\)/);
    assert.match(info, /Strictly Necessary/);
    assert.match(privacy, /<strong>Strictly Necessary:<\/strong> Your saved events/);
  });

  it('supports day-scoped gallery event filtering, shows event names, and maps gallery_images.event_id', () => {
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    const gallery = fs.readFileSync('src/pages/GalleryPage.tsx', 'utf8');
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');

    assert.match(api, /eventId:\s*row\.event_id \? String\(row\.event_id\) : null/);
    assert.match(api, /event_id:\s*meta\.eventId \|\| null/);
    assert.match(gallery, /All events/);
    assert.match(gallery, /Filter photos by event/);
    assert.match(gallery, /availableEvents/);
    assert.match(gallery, /galleryEvent:\s*''/);
    assert.match(admin, /id="gal-day"/);
    assert.match(admin, /id="gal-ev"/);
  });

  it('enforces gallery approval workflow, disables Drive upload for tech volunteers, and keeps public gallery live without SW caching', () => {
    const sw = fs.readFileSync('public/sw.js', 'utf8');
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    const gallery = fs.readFileSync('src/pages/GalleryPage.tsx', 'utf8');
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');

    // SW must never cache gallery_images
    const publicTablesBlock = sw.match(/const PUBLIC_SUPABASE_TABLES = \[([\s\S]*?)\];/);
    assert.ok(publicTablesBlock);
    assert.doesNotMatch(publicTablesBlock[1], /gallery_images/);
    assert.match(sw, /if \(url\.pathname\.includes\('\/rest\/v1\/gallery_images'\)\) return true;/);
    assert.match(sw, /const DATA_CACHE = 'kym-2027-data-v4';/);

    // Public gallery fetch filters approved only with no-store
    assert.match(api, /\/rest\/v1\/gallery_images\?select=\*&status=eq\.approved/);
    assert.match(api, /export async function approveGalleryImage/);
    assert.match(api, /cache:\s*'no-store'/);

    // Public Gallery live refresh every 60s + reconnect/focus/visibility
    assert.match(gallery, /window\.setInterval\(triggerLiveRefresh,\s*60_000\)/);
    assert.match(gallery, /window\.addEventListener\('online'/);
    assert.match(gallery, /window\.addEventListener\('focus'/);
    assert.match(gallery, /document\.addEventListener\('visibilitychange'/);
    assert.match(gallery, /g\.status !== 'pending'/);

    // Admin workflow: Sent for approval, Pending approval, Edit/Publish/Reject, Drive restricted to super_admin
    assert.match(admin, /Sent for approval/);
    assert.match(admin, /title="Pending approval"/);
    assert.match(admin, /title="My Uploads"/);
    assert.match(admin, /driveUrl && canEditGallery/);
    assert.match(admin, /handlePublishGallery/);
    assert.match(admin, /confirmLabel:\s*'Reject'/);
  });

  it('supports super_admin featured photos inside Festival Spirit carousel and Drive subfolder routing for Gallery & Lost/Found', () => {
    const sql = fs.readFileSync('supabase/migrations/0018_gallery_featured.sql', 'utf8');
    const gs = fs.readFileSync('scripts/google_drive_gallery_script.gs', 'utf8');
    const home = fs.readFileSync('src/pages/HomePage.tsx', 'utf8');
    const spirit = fs.readFileSync('src/components/FestivalSpiritCarousel.tsx', 'utf8');
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    assert.match(sql, /add column if not exists featured boolean/i);
    assert.match(gs, /13lYBP9hicyPSsdckb7QEW3ozL2l3aqA7/);
    assert.match(gs, /getTargetSubfolder_/);
    assert.match(api, /export async function setGalleryImageFeatured/);
    assert.match(admin, /setGalleryImageFeatured/);
    assert.match(admin, /Feature in Festival Spirit/);
    assert.match(admin, /Photo featured in Festival Spirit\./);
    assert.match(admin, /Photo removed from Festival Spirit\./);
    assert.doesNotMatch(admin, /Feature on Home/);
    assert.doesNotMatch(home, /featuredGallery|प्रमुख झलकियाँ|Featured Photos/);
    assert.match(spirit, /selectFestivalSpiritPhotos/);
    assert.match(spirit, /const featuredLabel = 'Featured';/);
    assert.match(spirit, /spirit-featured-badge/);

    // Verify featured survives deduplicating Supabase + Drive items regardless of order
    const combined = combineApprovedGalleryItems(
      [
        {
          id: 'dup-nonfeat',
          title: 'Shared Non-Featured',
          caption: '',
          day: 1,
          imageKey: 'https://example.com/shared.jpg',
          eventId: null,
          order: 1,
          featured: false,
        },
        {
          id: 'dup-feat',
          title: 'Shared Featured',
          caption: '',
          day: 1,
          imageKey: 'https://example.com/shared.jpg',
          eventId: null,
          order: 2,
          featured: true,
        },
      ],
      [
        {
          id: 'gdrive_1',
          title: 'Shared Drive Copy',
          caption: '',
          day: 1,
          imageKey: 'https://example.com/shared.jpg',
          eventId: null,
          order: 1000,
        },
        {
          id: 'gdrive_2',
          title: 'Drive Photo',
          caption: '',
          day: 2,
          imageKey: 'https://example.com/drive.jpg',
          eventId: null,
          order: 1001,
        },
      ],
    );
    assert.equal(combined.length, 2);
    assert.equal(combined[0].featured, true);

    // Verify 18-photo cap keeps featured first and fills remaining slots up to 18
    const makeItem = (i, featured) => ({
      id: `item-${featured ? 'f' : 'r'}-${i}`,
      title: `Photo ${i}`,
      caption: '',
      day: 1,
      imageKey: `https://example.com/${featured ? 'f' : 'r'}-${i}.jpg`,
      eventId: null,
      order: i,
      featured,
    });
    const mixed = selectFestivalSpiritPhotos(
      [
        ...Array.from({ length: 4 }, (_, i) => makeItem(i, true)),
        ...Array.from({ length: 20 }, (_, i) => makeItem(i, false)),
      ],
      [],
      18,
    );
    assert.equal(mixed.length, 18);
    assert.equal(mixed.filter((item) => item.featured).length, 4);
    assert.equal(mixed.slice(0, 4).every((item) => item.featured), true);

    // Verify >18 featured photos are NEVER dropped by the 18-photo limit
    const overFeatured = selectFestivalSpiritPhotos(
      [
        ...Array.from({ length: 22 }, (_, i) => makeItem(i, true)),
        ...Array.from({ length: 5 }, (_, i) => makeItem(i, false)),
      ],
      [],
      18,
    );
    assert.equal(overFeatured.length, 22);
    assert.equal(overFeatured.every((item) => item.featured), true);
  });

  it('implements ShareButton, PWA shortcuts, Helpdesk query desk, and Admin overview counts', () => {
    const manifest = JSON.parse(fs.readFileSync('public/manifest.webmanifest', 'utf8'));
    assert.ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length >= 4);
    const ui = fs.readFileSync('src/components/ui.tsx', 'utf8');
    assert.match(ui, /export function ShareButton/);
    const help = fs.readFileSync('src/pages/HelpPage.tsx', 'utf8');
    assert.match(help, /submitHelpQuery/);
    const sql = fs.readFileSync('supabase/migrations/0019_help_queries_and_overview.sql', 'utf8');
    assert.match(sql, /create table if not exists public\.help_queries/i);
    assert.match(sql, /create or replace function public\.get_admin_overview_counts/i);
    const fn = fs.readFileSync('supabase/functions/submit-help-query/index.ts', 'utf8');
    assert.match(fn, /challenges\.cloudflare\.com\/turnstile\/v0\/siteverify/);
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');
    assert.match(admin, /overviewCounts/);
    assert.match(admin, /activeTab === 'queries'/);
  });
});
