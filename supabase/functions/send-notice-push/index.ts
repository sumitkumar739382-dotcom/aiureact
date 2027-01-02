// Supabase Edge Function: send-notice-push
// Sends Web Push notifications for newly published notices ONLY.
// Authorization:
//   Requires a valid Supabase Auth Bearer token belonging to an active staff
//   member whose role is 'super_admin' or 'organiser' (checked server-side).
//
// Required Edge Function secrets:
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   VAPID_PUBLIC_KEY
//   VAPID_PRIVATE_KEY
// Optional secrets:
//   VAPID_SUBJECT    (defaults to "mailto:youthfest@bhu.ac.in")
//   ALLOWED_ORIGINS  (comma-separated, defaults to "https://youthfest.bhu.ac.in,https://youthfestbhu.vercel.app")

import webpush from 'npm:web-push@3.6.7';

const MAX_BODY_BYTES = 8 * 1024;
const SEND_BATCH_SIZE = 20;
const FETCH_PAGE_SIZE = 500;
const ALLOWED_ROLES = new Set(['super_admin', 'organiser']);
const ALLOWED_TYPES = new Set(['general', 'event', 'alert']);

interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

function getAllowedOrigins(): string[] {
  const raw = Deno.env.get('ALLOWED_ORIGINS') || 'https://youthfest.bhu.ac.in,https://youthfestbhu.vercel.app';
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = (req.headers.get('origin') || '').replace(/\/+$/, '');
  const allowed = getAllowedOrigins();
  const allowOrigin = allowed.includes(origin) ? origin : allowed[0] || 'https://youthfest.bhu.ac.in';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey',
    'Vary': 'Origin',
  };
}

function jsonResponse(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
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

function safeNoticeUrl(rawUrl: unknown, noticeId: string): string {
  if (typeof rawUrl === 'string') {
    const trimmed = rawUrl.trim();
    if (
      trimmed.startsWith('/notices') &&
      !trimmed.startsWith('//') &&
      !trimmed.includes('\\') &&
      !/[\x00-\x1f]/.test(trimmed)
    ) {
      return trimmed;
    }
  }
  return noticeId ? `/notices/${encodeURIComponent(noticeId)}` : '/notices';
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

async function authorizeStaff(
  req: Request,
  supabaseUrl: string,
  serviceKey: string,
  anonKey: string,
): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim() || '';
  if (!token) {
    return { ok: false, status: 401, error: 'Missing Authorization header.' };
  }

  // Verify the JWT with Supabase Auth
  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: anonKey || serviceKey,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!userRes.ok) {
    return { ok: false, status: 401, error: 'Invalid or expired staff session.' };
  }
  const userData = (await userRes.json().catch(() => null)) as { id?: string } | null;
  const userId = String(userData?.id || '').trim();
  if (!userId) {
    return { ok: false, status: 401, error: 'Invalid staff session.' };
  }

  // Verify active role in public.staff (only super_admin and organiser allowed)
  const staffUrl = `${supabaseUrl}/rest/v1/staff?id=eq.${encodeURIComponent(userId)}&select=role,disabled&limit=1`;
  let staffRes = await fetch(staffUrl, {
    method: 'GET',
    headers: serviceHeaders(serviceKey),
  });
  if (!staffRes.ok && anonKey) {
    staffRes = await fetch(staffUrl, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
    });
  }
  if (!staffRes.ok) {
    return { ok: false, status: 500, error: `Could not verify staff permissions (${staffRes.status}).` };
  }
  const rows = (await staffRes.json().catch(() => [])) as Array<{ role?: string; disabled?: boolean }>;
  const staffRow = rows[0];
  const role = String(staffRow?.role || '').trim();
  if (!staffRow || staffRow.disabled || !ALLOWED_ROLES.has(role)) {
    return { ok: false, status: 403, error: 'Only super_admin and organiser can send notice notifications.' };
  }

  if (!anonKey) {
    return { ok: false, status: 503, error: 'Server configuration is incomplete.' };
  }

  let rpcRes: Response;
  try {
    rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/is_staff_with`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ roles: [role] }),
    });
  } catch {
    return { ok: false, status: 403, error: 'Staff verification failed.' };
  }
  if (!rpcRes.ok) {
    return { ok: false, status: 403, error: 'Staff verification failed.' };
  }
  const isVerifiedStaff = await rpcRes.json().catch(() => null);
  if (isVerifiedStaff !== true) {
    return { ok: false, status: 403, error: 'Staff verification or MFA required.' };
  }

  return { ok: true, userId };
}

async function fetchAllSubscriptions(
  supabaseUrl: string,
  serviceKey: string,
): Promise<PushSubscriptionRow[]> {
  const all: PushSubscriptionRow[] = [];
  let offset = 0;

  while (true) {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/push_subscriptions?select=id,endpoint,p256dh,auth&order=created_at.asc`,
      {
        method: 'GET',
        headers: serviceHeaders(serviceKey, {
          Range: `${offset}-${offset + FETCH_PAGE_SIZE - 1}`,
        }),
      },
    );
    if (!res.ok) {
      throw new Error(`Failed to load subscriptions (${res.status})`);
    }
    const batch = (await res.json().catch(() => [])) as PushSubscriptionRow[];
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < FETCH_PAGE_SIZE) break;
    offset += FETCH_PAGE_SIZE;
  }

  return all;
}

async function deleteSubscriptionById(
  supabaseUrl: string,
  serviceKey: string,
  id: string,
): Promise<void> {
  await fetch(`${supabaseUrl}/rest/v1/push_subscriptions?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: serviceHeaders(serviceKey),
  });
}

Deno.serve(async (req: Request) => {
  const cors = buildCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405, cors);
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const vapidPublicKey = (Deno.env.get('VAPID_PUBLIC_KEY') || '').trim();
  const vapidPrivateKey = (Deno.env.get('VAPID_PRIVATE_KEY') || '').trim();
  const vapidSubject = (Deno.env.get('VAPID_SUBJECT') || 'mailto:youthfest@bhu.ac.in').trim();

  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'Server configuration is incomplete.' }, 503, cors);
  }
  if (!vapidPublicKey || !vapidPrivateKey) {
    return jsonResponse({ error: 'Push notifications are not configured on the server.' }, 503, cors);
  }

  const auth = await authorizeStaff(req, supabaseUrl, serviceKey, anonKey);
  if (!auth.ok) {
    return jsonResponse({ error: auth.error }, auth.status, cors);
  }

  const contentLength = Number(req.headers.get('content-length') || '0');
  if (contentLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Request payload is too large.' }, 413, cors);
  }

  let rawText = '';
  try {
    rawText = await req.text();
  } catch {
    return jsonResponse({ error: 'Could not read request body.' }, 400, cors);
  }
  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Request payload is too large.' }, 413, cors);
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400, cors);
  }

  const title = String(parsed?.title || '').trim().slice(0, 140);
  if (!title) {
    return jsonResponse({ error: 'Notice title is required.' }, 400, cors);
  }
  const body = String(parsed?.body || '').trim().slice(0, 400);
  const rawType = String(parsed?.type || 'general').trim();
  const type = ALLOWED_TYPES.has(rawType) ? rawType : 'general';
  const noticeId = String(parsed?.noticeId || '').trim().slice(0, 120);
  const url = safeNoticeUrl(parsed?.url, noticeId);

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  let subscriptions: PushSubscriptionRow[];
  try {
    subscriptions = await fetchAllSubscriptions(supabaseUrl, serviceKey);
  } catch {
    return jsonResponse({ error: 'Could not load push subscriptions.' }, 500, cors);
  }

  const notificationPayload = JSON.stringify({
    title: type === 'alert' ? `Alert: ${title}` : title,
    body,
    url,
    tag: noticeId ? `notice-${noticeId}` : 'kym-notice',
  });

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
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            notificationPayload,
            { TTL: 86400 },
          );
          sent += 1;
        } catch (err: unknown) {
          const statusCode = Number((err as { statusCode?: number })?.statusCode || 0);
          if (statusCode === 404 || statusCode === 410) {
            removed += 1;
            await deleteSubscriptionById(supabaseUrl, serviceKey, sub.id).catch(() => {});
          } else {
            failed += 1;
          }
        }
      }),
    );
  }

  return jsonResponse({ sent, removed, failed }, 200, cors);
});
