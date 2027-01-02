import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

describe('Web Push notifications for new notices', () => {
  it('defines push_subscriptions migration with RLS, https check, no public SELECT, and narrow RPCs', () => {
    const sql = fs.readFileSync('supabase/migrations/0015_push_subscriptions.sql', 'utf8');
    assert.match(sql, /create table if not exists public\.push_subscriptions/i);
    assert.match(sql, /endpoint text not null unique check \(endpoint ~ '\^https:\/\/'/i);
    assert.match(sql, /alter table public\.push_subscriptions enable row level security/i);
    assert.match(sql, /revoke all on table public\.push_subscriptions from public, anon, authenticated/i);
    assert.match(sql, /grant all on table public\.push_subscriptions to service_role/i);
    assert.match(sql, /create or replace function public\.save_push_subscription/i);
    assert.match(sql, /create or replace function public\.delete_push_subscription/i);
  });

  it('send-notice-push Edge Function enforces super_admin/organiser auth, env-only VAPID private key, and cleans up 404/410', () => {
    const fn = fs.readFileSync('supabase/functions/send-notice-push/index.ts', 'utf8');
    assert.match(fn, /const ALLOWED_ROLES = new Set\(\['super_admin', 'organiser'\]\)/);
    assert.match(fn, /Deno\.env\.get\('VAPID_PRIVATE_KEY'\)/);
    assert.match(fn, /Deno\.env\.get\('VAPID_PUBLIC_KEY'\)/);
    assert.match(fn, /\/auth\/v1\/user/);
    assert.match(fn, /\/rest\/v1\/staff\?id=eq\./);
    assert.match(fn, /\/rest\/v1\/rpc\/is_staff_with/);
    assert.match(fn, /method:\s*'POST'/);
    assert.match(fn, /apikey:\s*anonKey/);
    assert.match(fn, /Authorization:\s*`Bearer \$\{token\}`/);
    assert.match(fn, /body:\s*JSON\.stringify\(\{\s*roles:\s*\[role\]\s*\}\)/);
    assert.match(fn, /isVerifiedStaff !== true/);
    assert.match(fn, /statusCode === 404 \|\| statusCode === 410/);
    assert.match(fn, /'X-Content-Type-Options':\s*'nosniff'/);
    assert.match(fn, /'Cache-Control':\s*'no-store'/);
    assert.doesNotMatch(fn, /Access-Control-Allow-Origin':\s*'\*'/);
  });

  it('client never exposes private VAPID key and never prompts for notification permission on load', () => {
    const config = fs.readFileSync('src/config.ts', 'utf8');
    const envExample = fs.readFileSync('.env.example', 'utf8');
    const pushSvc = fs.readFileSync('src/services/pushNotifications.ts', 'utf8');
    const notices = fs.readFileSync('src/pages/NoticesPage.tsx', 'utf8');

    assert.match(config, /VITE_VAPID_PUBLIC_KEY/);
    assert.doesNotMatch(config, /VITE_VAPID_PRIVATE_KEY/);
    assert.match(envExample, /VITE_VAPID_PUBLIC_KEY=""/);
    assert.doesNotMatch(envExample, /VITE_VAPID_PRIVATE_KEY/);

    // Only subscribeToNoticePush (click handler) requests permission
    assert.equal((pushSvc.match(/Notification\.requestPermission\(\)/g) || []).length, 1);
    assert.doesNotMatch(notices, /Notification\.requestPermission/);
    assert.match(notices, /Enable notifications/);
    assert.match(notices, /getPushSubscriptionState/);
    assert.match(notices, /handleTogglePush/);
  });

  it('AdminPage sends push notification only when creating a new notice (never on edit)', () => {
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');
    const api = fs.readFileSync('src/services/api.ts', 'utf8');

    assert.match(api, /Prefer:\s*'return=representation'/);
    assert.equal((admin.match(/sendNoticePushNotification\(/g) || []).length, 1);
    assert.match(admin, /if\s*\(canPostNotices\)\s*\{[\s\S]*?sendNoticePushNotification\(/);
    const editIdx = admin.indexOf('await adminUpdateNotice(');
    const createIdx = admin.indexOf('await adminCreateNotice(');
    const pushIdx = admin.indexOf('sendNoticePushNotification(');
    assert.ok(editIdx > 0 && createIdx > editIdx && pushIdx > createIdx);
  });

  it('registers /sw.js for push notifications even before offlineCache consent', () => {
    const ctx = fs.readFileSync('src/context/AppContext.tsx', 'utf8');
    const pushSvc = fs.readFileSync('src/services/pushNotifications.ts', 'utf8');
    assert.match(ctx, /if\s*\('serviceWorker' in navigator\)/);
    assert.match(pushSvc, /navigator\.serviceWorker\.register\('\/sw\.js'\)/);
  });

  it('renders an in-app NotificationPrompt popup that triggers subscribeToNoticePush on click and re-prompts on schedule save', () => {
    const prompt = fs.readFileSync('src/components/NotificationPrompt.tsx', 'utf8');
    const layout = fs.readFileSync('src/components/Layout.tsx', 'utf8');
    const ctx = fs.readFileSync('src/context/AppContext.tsx', 'utf8');
    assert.match(layout, /<NotificationPrompt \/>/);
    assert.match(prompt, /subscribeToNoticePush/);
    assert.doesNotMatch(prompt, /Notification\.requestPermission/);
    assert.match(prompt, /Allow Notifications/);
    assert.match(prompt, /pushPromptNonce/);
    assert.match(ctx, /if \(!exists\) \{\s*setPushPromptNonce\(\(n\) => n \+ 1\);/);
  });

  it('checks saved events for 30-minute reminders via getEventStartTimestampMs and showSavedEventReminder', () => {
    const ctx = fs.readFileSync('src/context/AppContext.tsx', 'utf8');
    const pushSvc = fs.readFileSync('src/services/pushNotifications.ts', 'utf8');
    const helpers = fs.readFileSync('src/utils/helpers.ts', 'utf8');
    assert.match(helpers, /export function getEventStartTimestampMs\(/);
    assert.match(helpers, /\+05:30/);
    assert.match(pushSvc, /export async function showSavedEventReminder\(/);
    assert.match(ctx, /REMIND_WINDOW_MS = 30 \* 60 \* 1000/);
    assert.match(ctx, /showSavedEventReminder\(/);
  });

  it('defines server-side 30-min event reminder migration, Edge Function, and client sync', () => {
    const sql = fs.readFileSync('supabase/migrations/0016_saved_event_reminders.sql', 'utf8');
    const fn = fs.readFileSync('supabase/functions/send-event-reminders/index.ts', 'utf8');
    const pushSvc = fs.readFileSync('src/services/pushNotifications.ts', 'utf8');
    const ctx = fs.readFileSync('src/context/AppContext.tsx', 'utf8');
    assert.match(sql, /saved_event_ids text\[\]/);
    assert.match(sql, /reminded_event_keys text\[\]/);
    assert.match(sql, /create or replace function public\.sync_push_saved_events/i);
    assert.match(fn, /isAuthorizedCron/);
    assert.match(fn, /REMIND_WINDOW_MS = 30 \* 60 \* 1000/);
    assert.match(fn, /webpush\.sendNotification/);
    assert.match(pushSvc, /export async function syncSavedEventsToPush/);
    assert.match(ctx, /syncSavedEventsToPush\(prefs\.savedEventIds\)/);
  });

  it('service worker handles push and notificationclick safely while keeping SHELL_CACHE v45', () => {
    const sw = fs.readFileSync('public/sw.js', 'utf8');
    assert.match(sw, /const SHELL_CACHE = 'kym-2027-v45';/);
    assert.match(sw, /self\.addEventListener\('push'/);
    assert.match(sw, /self\.addEventListener\('notificationclick'/);
    assert.match(sw, /function safeNotificationPath/);
    assert.match(sw, /showNotification\(/);
  });

  it('enforces Web Push hostname allowlist in migration 0030, setup_all.sql, and both push Edge Functions', () => {
    const sql = fs.readFileSync('supabase/migrations/0030_push_endpoint_allowlist.sql', 'utf8');
    const setupAll = fs.readFileSync('supabase/setup_all.sql', 'utf8');
    assert.match(sql, /create or replace function public\.is_allowed_push_endpoint/i);
    assert.match(sql, /push_subscriptions_endpoint_allowlist_check/i);
    assert.match(sql, /if not public\.is_allowed_push_endpoint\(v_endpoint\)/i);
    assert.match(sql, /create or replace function public\.sync_push_saved_events/i);
    assert.match(sql, /delete from public\.push_subscriptions\s+where not public\.is_allowed_push_endpoint\(endpoint\)/i);
    assert.match(setupAll, /Migration 0030: Enforce Web Push endpoint hostname allowlist/);
    assert.match(setupAll, /create or replace function public\.is_allowed_push_endpoint/i);

    for (const file of [
      'supabase/functions/send-notice-push/index.ts',
      'supabase/functions/send-event-reminders/index.ts',
    ]) {
      const src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
      assert.doesNotMatch(src, /function isSafeHttpsEndpoint/);
      assert.match(src, /if \(!isSafePushEndpoint\(sub\.endpoint\)\)/);

      const start = src.indexOf('const ALLOWED_PUSH_EXACT_HOSTS =');
      const end = src.indexOf('\n}\n', src.indexOf('function isSafePushEndpoint('));
      assert.ok(start >= 0 && end > start, `Allowlist helper missing in ${file}`);
      const snippet = src
        .slice(start, end + 2)
        .replace('(rawEndpoint: string): boolean', '(rawEndpoint)')
        .replace('let parsed: URL;', 'let parsed;');
      const isSafePushEndpoint = new Function(`${snippet}\nreturn isSafePushEndpoint;`)();

      // Valid browser push service endpoints
      assert.equal(isSafePushEndpoint('https://fcm.googleapis.com/fcm/send/abc123'), true);
      assert.equal(isSafePushEndpoint('https://android.googleapis.com/gcm/send/xyz'), true);
      assert.equal(isSafePushEndpoint('https://fcmtoken.googleapis.com/token/xyz'), true);
      assert.equal(isSafePushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc'), true);
      assert.equal(isSafePushEndpoint('https://web.push.apple.com/QAbc123'), true);
      assert.equal(isSafePushEndpoint('https://wns2-bl2p.notify.windows.com/w/?token=abc'), true);
      assert.equal(isSafePushEndpoint('https://FCM.GOOGLEAPIS.COM:443/fcm/send/abc'), true);
      assert.equal(isSafePushEndpoint('https://region.push.apple.com/sub/abc'), true);

      // Blocked SSRF / bypass attempts
      assert.equal(isSafePushEndpoint('http://fcm.googleapis.com/fcm/send/abc'), false);
      assert.equal(isSafePushEndpoint('https://example.com/hook'), false);
      assert.equal(isSafePushEndpoint('https://127.0.0.1/admin'), false);
      assert.equal(isSafePushEndpoint('https://169.254.169.254/latest/meta-data/'), false);
      assert.equal(isSafePushEndpoint('https://[::1]/'), false);
      assert.equal(isSafePushEndpoint('https://fcm.googleapis.com.evil.com/fcm/send/abc'), false);
      assert.equal(isSafePushEndpoint('https://evil-fcm.googleapis.com/fcm/send/abc'), false);
      assert.equal(isSafePushEndpoint('https://fcm.googleapis.com@evil.com/fcm/send/abc'), false);
      assert.equal(isSafePushEndpoint('https://fcm.googleapis.com:8443/fcm/send/abc'), false);
      assert.equal(isSafePushEndpoint('https://evil.notify.windows.com.attacker.com/x'), false);
      assert.equal(isSafePushEndpoint('https://fcm.googleapis.com./fcm/send/abc'), false);
      assert.equal(isSafePushEndpoint('https://fcm.googleapis.com\\evil.com/abc'), false);
      assert.equal(isSafePushEndpoint(''), false);
    }
  });
});

describe('Events page Venue filter', () => {
  it('AppContext preserves query strings and initializes eventVenue filter', () => {
    const ctx = fs.readFileSync('src/context/AppContext.tsx', 'utf8');
    assert.match(ctx, /eventVenue:\s*string;/);
    assert.match(ctx, /eventVenue:\s*'',/);
    assert.match(ctx, /search:\s*string;/);
    assert.match(ctx, /window\.location\.search/);
    assert.match(ctx, /`\$\{url\.pathname\}\$\{url\.search\}`/);
  });

  it('EventsPage renders ticket-style Day, Category, and Venue dropdowns with ?venue= preselection and Clear filters', () => {
    const page = fs.readFileSync('src/pages/EventsPage.tsx', 'utf8');
    const css = fs.readFileSync('src/styles/style.css', 'utf8');

    assert.match(page, /'All Venues'/);
    assert.match(page, /'Venue'/);
    assert.match(page, /'Clear filters'/);
    assert.match(page, /venuesWithEvents/);
    assert.match(page, /params\.get\('venue'\)/);
    assert.match(page, /if \(filters\.eventVenue && ev\.venueId !== filters\.eventVenue\) return false;/);
    assert.match(page, /count=\{String\(filtered\.length\)\}/);
    assert.match(page, /id="events-filter-day"/);
    assert.match(page, /id="events-filter-category"/);
    assert.match(page, /id="events-filter-venue"/);
    assert.match(page, /aria-haspopup="listbox"/);
    assert.match(page, /role="listbox"/);
    assert.match(page, /role="option"/);
    assert.match(page, /s\.my_schedule_title\} \(\$\{savedSet\.size\}\)/);
    assert.doesNotMatch(page, /events-filter-drawer|events-mobile-filter-btn|scrollActiveChipHorizontally/);

    const start = css.indexOf('/* Ticket-style Events filter panel');
    assert.ok(start >= 0, 'Ticket filter CSS section must exist');
    const section = css.slice(start, css.indexOf('.chip-row {', start));
    assert.match(section, /overflow:\s*visible;/);
    assert.match(section, /min-height:\s*48px;/);
    assert.match(section, /\[data-theme="dark"\] \.ticket-filter-surface/);
    assert.doesNotMatch(section, /backdrop-filter:|filter:\s*blur|@keyframes|animation:/);
    assert.doesNotMatch(css, /\.events-drawer-panel|\.events-mobile-filter-btn|\.events-filters-sticky/);
  });
});
