// Supabase Edge Function: submit-bug-report
// Accepts footer "Report a Bug" submissions after verifying Cloudflare Turnstile
// server-side and enforcing per-IP rate limiting.
//
// Required Edge Function secrets:
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   TURNSTILE_SECRET_KEY
// Optional secrets:
//   ALLOWED_ORIGINS (comma-separated, defaults to "https://youthfest.bhu.ac.in,https://youthfestbhu.vercel.app")
//   RATE_LIMIT_SALT (optional extra salt for IP hashing)

const MAX_BODY_BYTES = 16 * 1024;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_WINDOW_SECONDS = 15 * 60;
const RATE_LIMIT_MAX_REQUESTS = 50;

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
    Vary: 'Origin',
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

function getClientIp(req: Request): string {
  const cf = req.headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return 'unknown';
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyTurnstile(token: string, secret: string, ip: string): Promise<boolean> {
  if (!token || !secret) return false;
  const body = new URLSearchParams();
  body.set('secret', secret);
  body.set('response', token);
  if (ip && ip !== 'unknown') body.set('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!res.ok) return false;
  const data = (await res.json().catch(() => null)) as { success?: boolean } | null;
  return Boolean(data?.success);
}

async function checkRateLimit(supabaseUrl: string, serviceKey: string, ipHash: string): Promise<boolean> {
  const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/check_lost_found_rate_limit`, {
    method: 'POST',
    headers: serviceHeaders(serviceKey, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      p_ip_hash: ipHash,
      p_window_seconds: RATE_LIMIT_WINDOW_SECONDS,
      p_max_requests: RATE_LIMIT_MAX_REQUESTS,
    }),
  });
  if (rpcRes.ok) {
    const allowed = await rpcRes.json().catch(() => false);
    return allowed === true;
  }
  // Fail closed on any RPC error; only fall back if the RPC is not yet deployed (404).
  if (rpcRes.status !== 404) {
    return false;
  }
  const sinceIso = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();
  const countRes = await fetch(
    `${supabaseUrl}/rest/v1/lost_found_rate_limits?select=id&ip_hash=eq.${encodeURIComponent(ipHash)}&created_at=gte.${encodeURIComponent(sinceIso)}`,
    { method: 'GET', headers: serviceHeaders(serviceKey) },
  );
  if (!countRes.ok) return false;
  const rows = await countRes.json().catch(() => null);
  if (!Array.isArray(rows) || rows.length >= RATE_LIMIT_MAX_REQUESTS) return false;
  const recordRes = await fetch(`${supabaseUrl}/rest/v1/lost_found_rate_limits`, {
    method: 'POST',
    headers: serviceHeaders(serviceKey, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify({ ip_hash: ipHash }),
  });
  return recordRes.ok;
}

Deno.serve(async (req: Request) => {
  const cors = buildCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405, cors);
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const turnstileSecret = Deno.env.get('TURNSTILE_SECRET_KEY') || '';
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ ok: false, error: 'Server is not configured.' }, 503, cors);
  }
  if (!turnstileSecret) {
    return jsonResponse({ ok: false, error: 'Verification service is not configured.' }, 503, cors);
  }

  const contentLength = Number(req.headers.get('content-length') || '0');
  if (contentLength > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: 'Request payload is too large.' }, 413, cors);
  }

  const rawText = await req.text().catch(() => '');
  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: 'Request payload is too large.' }, 413, cors);
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400, cors);
  }

  const turnstileToken = String(parsed?.turnstileToken || '').trim();
  const clientIp = getClientIp(req);
  const verified = await verifyTurnstile(turnstileToken, turnstileSecret, clientIp);
  if (!verified) {
    return jsonResponse({ ok: false, error: 'Security verification failed. Please try again.' }, 400, cors);
  }

  const salt = Deno.env.get('RATE_LIMIT_SALT') || turnstileSecret.slice(0, 16) || 'kym2027';
  const ipHash = await sha256Hex(`bug|${clientIp}|${salt}`);
  const allowed = await checkRateLimit(supabaseUrl, serviceKey, ipHash);
  if (!allowed) {
    return jsonResponse({ ok: false, error: 'Too many bug reports sent. Please try again later.' }, 429, cors);
  }

  const summary = String(parsed?.summary || '').trim().slice(0, 120);
  const description = String(parsed?.description || '').trim().slice(0, 1500);
  const pageUrl = String(parsed?.pageUrl || '').trim().slice(0, 300) || null;
  const reporterName = String(parsed?.reporterName || '').trim().slice(0, 80) || null;
  const reporterContact = String(parsed?.reporterContact || '').trim().slice(0, 120) || null;
  const deviceInfo = String(parsed?.deviceInfo || '').trim().slice(0, 300) || null;
  const rawReqId = String(parsed?.clientRequestId || '').trim();
  const clientRequestId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawReqId)
    ? rawReqId
    : null;

  if (summary.length < 3) {
    return jsonResponse({ ok: false, error: 'Please enter a short summary (at least 3 characters).' }, 400, cors);
  }
  if (description.length < 10) {
    return jsonResponse({ ok: false, error: 'Please describe the issue (at least 10 characters).' }, 400, cors);
  }

  const insertBody: Record<string, unknown> = {
    summary,
    description,
    page_url: pageUrl,
    reporter_name: reporterName,
    reporter_contact: reporterContact,
    device_info: deviceInfo,
    status: 'open',
  };
  if (clientRequestId) {
    insertBody.client_request_id = clientRequestId;
  }

  const insertRes = await fetch(`${supabaseUrl}/rest/v1/bug_reports`, {
    method: 'POST',
    headers: serviceHeaders(serviceKey, {
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    }),
    body: JSON.stringify(insertBody),
  });

  if (insertRes.status === 409 && clientRequestId) {
    const existingRes = await fetch(
      `${supabaseUrl}/rest/v1/bug_reports?client_request_id=eq.${encodeURIComponent(clientRequestId)}&select=id&limit=1`,
      { method: 'GET', headers: serviceHeaders(serviceKey) },
    );
    const existingRows = (await existingRes.json().catch(() => [])) as Array<{ id?: string }>;
    const existingId = existingRows[0]?.id ? String(existingRows[0].id) : '';
    return jsonResponse({ ok: true, id: existingId, duplicate: true }, 200, cors);
  }

  if (!insertRes.ok) {
    return jsonResponse({ ok: false, error: 'Could not save bug report right now.' }, 502, cors);
  }

  const created = await insertRes.json().catch(() => []);
  const id = Array.isArray(created) && created[0]?.id ? String(created[0].id) : '';
  return jsonResponse({ ok: true, id, duplicate: false }, 201, cors);
});
