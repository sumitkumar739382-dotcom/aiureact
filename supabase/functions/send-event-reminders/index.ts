// Supabase Edge Function: send-event-reminders
// Sends Web Push reminders 30 minutes before saved events start, even when the
// user's browser/PWA is completely closed.
//
// Authorization:
//   Requires either:
//   - `Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>`, or
//   - `x-cron-secret: <CRON_SECRET>`
//
// Required Edge Function secrets:
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   VAPID_PUBLIC_KEY
//   VAPID_PRIVATE_KEY
// Optional secrets:
//   CRON_SECRET      (recommended for pg_cron / external scheduler calls)
//   VAPID_SUBJECT    (defaults to "mailto:youthfest@bhu.ac.in")

import webpush from 'npm:web-push@3.6.7';

const REMIND_WINDOW_MS = 30 * 60 * 1000;
const SEND_BATCH_SIZE = 20;
const FETCH_PAGE_SIZE = 500;

const DAY_DATES: Record<number, string> = {
  1: '2027-01-06',
  2: '2027-01-07',
  3: '2027-01-08',
  4: '2027-01-09',
  5: '2027-01-10',
};

interface EventRow {
  id: string;
  title: string;
}

interface EventSlotRow {
  event_id: string;
  day?: number | null;
  start_time?: string | null;
  venue_id?: string | null;
}

interface VenueRow {
  id: string;
  name: string;
}

interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  saved_event_ids: string[] | null;
  reminded_event_keys: string[] | null;
}

interface UpcomingEvent {
  id: string;
  title: string;
  startTime: string;
  startMs: number;
  minsLeft: number;
  venueName: string;
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function serviceHeaders(serviceKey: string, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: serviceKey,
    ...extra,
  };
  if (!serviceKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }
  return headers;
}

function startTimeToMinutes(time: string | null | undefined): number {
  const raw = String(time || '').trim();
  const m = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!m) return Number.MAX_SAFE_INTEGER;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const amPm = (m[3] || '').toUpperCase();
  if (min < 0 || min > 59) return Number.MAX_SAFE_INTEGER;
  if (amPm) {
    if (h < 1 || h > 12) return Number.MAX_SAFE_INTEGER;
    if (amPm === 'AM' && h === 12) h = 0;
    else if (amPm === 'PM' && h !== 12) h += 12;
  } else if (h < 0 || h > 23) {
    return Number.MAX_SAFE_INTEGER;
  }
  return h * 60 + min;
}

function getEventStartMs(day: number | null | undefined, startTime: string | null | undefined): number | null {
  if (!day || !DAY_DATES[day]) return null;
  const mins = startTimeToMinutes(startTime);
  if (mins >= Number.MAX_SAFE_INTEGER) return null;
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  const ts = Date.parse(`${DAY_DATES[day]}T${hh}:${mm}:00+05:30`);
  return Number.isFinite(ts) ? ts : null;
}

const ALLOWED_PUSH_EXACT_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.googleapis.com',
  'fcmtoken.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
]);

const ALLOWED_PUSH_SUFFIX_PATTERNS = [
  /^([a-z0-9-]+\.)+notify\.windows\.com$/,
  /^([a-z0-9-]+\.)+push\.apple\.com$/,
  /^([a-z0-9-]+\.)+push\.services\.mozilla\.com$/,
];

function isSafePushEndpoint(rawEndpoint: string): boolean {
  const endpoint = String(rawEndpoint || '').trim();
  if (!endpoint || endpoint.length > 2048) return false;
  if (/[\\\x00-\x1f\x7f\s]/.test(endpoint)) return false;
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host.endsWith('.') || host.includes('..')) return false;
  if (ALLOWED_PUSH_EXACT_HOSTS.has(host)) return true;
  return ALLOWED_PUSH_SUFFIX_PATTERNS.some((pattern) => pattern.test(host));
}

function isAuthorizedCron(req: Request, serviceKey: string, cronSecret: string): boolean {
  const authHeader = (req.headers.get('authorization') || '').trim();
  const bearer = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || '';
  if (bearer && serviceKey && bearer === serviceKey) return true;
  const headerSecret = (req.headers.get('x-cron-secret') || '').trim();
  if (headerSecret && cronSecret && headerSecret === cronSecret) return true;
  return false;
}

async function fetchJson<T>(url: string, serviceKey: string, extraHeaders: Record<string, string> = {}): Promise<T> {
  const res = await fetch(url, {
    method: 'GET',
    headers: serviceHeaders(serviceKey, extraHeaders),
  });
  if (!res.ok) {
    throw new Error(`Supabase fetch failed (${res.status})`);
  }
  return (await res.json()) as T;
}

async function fetchMatchingSubscriptions(
  supabaseUrl: string,
  serviceKey: string,
  eventIds: string[],
): Promise<PushSubscriptionRow[]> {
  if (eventIds.length === 0) return [];
  const all: PushSubscriptionRow[] = [];
  const overlapFilter = `ov.{${eventIds.map((id) => `"${id.replace(/"/g, '')}"`).join(',')}}`;
  let offset = 0;

  while (true) {
    const batch = await fetchJson<PushSubscriptionRow[]>(
      `${supabaseUrl}/rest/v1/push_subscriptions?select=id,endpoint,p256dh,auth,saved_event_ids,reminded_event_keys&saved_event_ids=${encodeURIComponent(overlapFilter)}&order=created_at.asc`,
      serviceKey,
      { Range: `${offset}-${offset + FETCH_PAGE_SIZE - 1}` },
    );
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < FETCH_PAGE_SIZE) break;
    offset += FETCH_PAGE_SIZE;
  }

  return all;
}

async function updateRemindedKeys(
  supabaseUrl: string,
  serviceKey: string,
  id: string,
  keys: string[],
): Promise<void> {
  await fetch(`${supabaseUrl}/rest/v1/push_subscriptions?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: serviceHeaders(serviceKey, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ reminded_event_keys: keys.slice(-100) }),
  });
}

async function deleteSubscriptionById(supabaseUrl: string, serviceKey: string, id: string): Promise<void> {
  await fetch(`${supabaseUrl}/rest/v1/push_subscriptions?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: serviceHeaders(serviceKey),
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const cronSecret = (Deno.env.get('CRON_SECRET') || '').trim();
  const vapidPublicKey = (Deno.env.get('VAPID_PUBLIC_KEY') || '').trim();
  const vapidPrivateKey = (Deno.env.get('VAPID_PRIVATE_KEY') || '').trim();
  const vapidSubject = (Deno.env.get('VAPID_SUBJECT') || 'mailto:youthfest@bhu.ac.in').trim();

  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'Server configuration is incomplete.' }, 503);
  }
  if (!isAuthorizedCron(req, serviceKey, cronSecret)) {
    return jsonResponse({ error: 'Unauthorized.' }, 401);
  }
  if (!vapidPublicKey || !vapidPrivateKey) {
    return jsonResponse({ error: 'Push notifications are not configured on the server.' }, 503);
  }

  const [events, slots, venues] = await Promise.all([
    fetchJson<EventRow[]>(`${supabaseUrl}/rest/v1/events?select=id,title`, serviceKey),
    fetchJson<EventSlotRow[]>(`${supabaseUrl}/rest/v1/event_slots?select=event_id,day,start_time,venue_id`, serviceKey),
    fetchJson<VenueRow[]>(`${supabaseUrl}/rest/v1/venues?select=id,name`, serviceKey),
  ]);

  const slotMap = new Map<string, EventSlotRow>();
  for (const s of slots || []) {
    if (s.event_id && !slotMap.has(s.event_id)) {
      slotMap.set(s.event_id, s);
    }
  }
  const venueMap = new Map((venues || []).map((v) => [v.id, v.name]));

  const now = Date.now();
  const upcomingEvents: UpcomingEvent[] = [];
  for (const ev of events || []) {
    const slot = slotMap.get(ev.id);
    const day = slot?.day ?? null;
    const startTime = String(slot?.start_time || '').trim();
    const venueId = String(slot?.venue_id || '').trim();
    const startMs = getEventStartMs(day, startTime);
    if (startMs == null) continue;
    const diffMs = startMs - now;
    if (diffMs > 0 && diffMs <= REMIND_WINDOW_MS) {
      upcomingEvents.push({
        id: ev.id,
        title: ev.title,
        startTime,
        startMs,
        minsLeft: Math.max(1, Math.round(diffMs / 60000)),
        venueName: venueMap.get(venueId) || '',
      });
    }
  }

  if (upcomingEvents.length === 0) {
    return jsonResponse({ upcoming: 0, sent: 0, removed: 0, failed: 0 }, 200);
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const upcomingById = new Map(upcomingEvents.map((e) => [e.id, e]));
  const subscriptions = await fetchMatchingSubscriptions(
    supabaseUrl,
    serviceKey,
    upcomingEvents.map((e) => e.id),
  );

  let sent = 0;
  let removed = 0;
  let failed = 0;

  for (let i = 0; i < subscriptions.length; i += SEND_BATCH_SIZE) {
    const batch = subscriptions.slice(i, i + SEND_BATCH_SIZE);
    await Promise.all(
      batch.map(async (sub) => {
        if (!isSafePushEndpoint(sub.endpoint)) {
          removed += 1;
          await deleteSubscriptionById(supabaseUrl, serviceKey, sub.id).catch(() => {});
          return;
        }
        const saved = Array.isArray(sub.saved_event_ids) ? sub.saved_event_ids : [];
        const reminded = new Set(Array.isArray(sub.reminded_event_keys) ? sub.reminded_event_keys : []);
        let subDeleted = false;
        let keysUpdated = false;

        for (const eventId of saved) {
          if (subDeleted) break;
          const ev = upcomingById.get(eventId);
          if (!ev) continue;
          const key = `${ev.id}@${ev.startMs}`;
          if (reminded.has(key)) continue;

          const payload = JSON.stringify({
            title: `Starting in ${ev.minsLeft} min: ${ev.title}`,
            body: ev.venueName ? `${ev.venueName} · Starts at ${ev.startTime}` : `Starts at ${ev.startTime}`,
            url: `/events/${encodeURIComponent(ev.id)}`,
            tag: `event-reminder-${ev.id}`,
          });

          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              payload,
              { TTL: 1800 },
            );
            sent += 1;
            reminded.add(key);
            keysUpdated = true;
          } catch (err: unknown) {
            const statusCode = Number((err as { statusCode?: number })?.statusCode || 0);
            if (statusCode === 404 || statusCode === 410) {
              removed += 1;
              subDeleted = true;
              await deleteSubscriptionById(supabaseUrl, serviceKey, sub.id).catch(() => {});
            } else {
              failed += 1;
            }
          }
        }

        if (!subDeleted && keysUpdated) {
          await updateRemindedKeys(supabaseUrl, serviceKey, sub.id, Array.from(reminded)).catch(() => {});
        }
      }),
    );
  }

  return jsonResponse({ upcoming: upcomingEvents.length, sent, removed, failed }, 200);
});
