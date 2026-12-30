// Supabase Edge Function: get-ga-analytics
// Returns live and 7-day Google Analytics 4 (GA4) metrics for the Admin Portal.
// Authorization:
//   Requires a valid Supabase Auth Bearer token belonging to any active staff
//   member (super_admin, organiser, tech_volunteer, volunteer) with disabled=false.
//
// Required Edge Function secrets:
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   GA4_PROPERTY_ID           (numeric GA4 property ID, e.g. "412345678")
//   GA4_SERVICE_ACCOUNT_JSON  (JSON key for a Google Cloud Service Account with Analytics Viewer access)
// Optional secrets:
//   ALLOWED_ORIGINS           (comma-separated, defaults to "https://youthfestbhu.vercel.app")

const ACTIVE_STAFF_ROLES = new Set(['super_admin', 'organiser', 'tech_volunteer', 'volunteer']);

interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

let cachedGoogleToken: CachedToken | null = null;

function getAllowedOrigins(): string[] {
  const raw = Deno.env.get('ALLOWED_ORIGINS') || 'https://youthfestbhu.vercel.app';
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = (req.headers.get('origin') || '').replace(/\/+$/, '');
  const allowed = getAllowedOrigins();
  const allowOrigin = allowed.includes(origin) ? origin : allowed[0] || 'https://youthfestbhu.vercel.app';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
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

async function authorizeAnyActiveStaff(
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
  if (!staffRow || staffRow.disabled || !ACTIVE_STAFF_ROLES.has(String(staffRow.role || ''))) {
    return { ok: false, status: 403, error: 'Active staff account required to view analytics.' };
  }

  return { ok: true, userId };
}

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const clean = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getGoogleAccessToken(sa: ServiceAccountKey): Promise<string> {
  const nowMs = Date.now();
  if (cachedGoogleToken && cachedGoogleToken.expiresAtMs > nowMs + 60_000) {
    return cachedGoogleToken.accessToken;
  }

  const nowSec = Math.floor(nowMs / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/analytics.readonly',
      aud: tokenUri,
      exp: nowSec + 3600,
      iat: nowSec,
    }),
  );
  const signingInput = `${header}.${claimSet}`;

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput),
  );
  const assertion = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenRes = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });
  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => '');
    throw new Error(`Google OAuth failed (${tokenRes.status}): ${errText.slice(0, 180)}`);
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!tokenJson.access_token) {
    throw new Error('Google OAuth response missing access_token.');
  }

  cachedGoogleToken = {
    accessToken: tokenJson.access_token,
    expiresAtMs: nowMs + Math.max(300, Number(tokenJson.expires_in || 3600) - 120) * 1000,
  };
  return cachedGoogleToken.accessToken;
}

interface GaReportResponse {
  rows?: Array<{
    dimensionValues?: Array<{ value?: string }>;
    metricValues?: Array<{ value?: string }>;
  }>;
}

async function runGaEndpoint(
  propertyId: string,
  endpoint: 'runRealtimeReport' | 'runReport',
  accessToken: string,
  body: Record<string, unknown>,
): Promise<GaReportResponse> {
  const res = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:${endpoint}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`GA4 ${endpoint} failed (${res.status}): ${txt.slice(0, 180)}`);
  }
  return (await res.json()) as GaReportResponse;
}

function metricNum(res: GaReportResponse, rowIdx = 0, metricIdx = 0): number {
  const raw = res.rows?.[rowIdx]?.metricValues?.[metricIdx]?.value;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

Deno.serve(async (req: Request) => {
  const cors = buildCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors });
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405, cors);
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'Server missing Supabase configuration.' }, 500, cors);
  }

  const auth = await authorizeAnyActiveStaff(req, supabaseUrl, serviceKey, anonKey);
  if (!auth.ok) {
    return jsonResponse({ error: auth.error }, auth.status, cors);
  }

  const propertyId = (Deno.env.get('GA4_PROPERTY_ID') || '').trim().replace(/^properties\//, '');
  const rawSa = (Deno.env.get('GA4_SERVICE_ACCOUNT_JSON') || '').trim();
  if (!propertyId || !rawSa) {
    return jsonResponse(
      {
        ok: true,
        configured: false,
        reason: 'GA4_PROPERTY_ID and GA4_SERVICE_ACCOUNT_JSON secrets are not set in Supabase.',
      },
      200,
      cors,
    );
  }

  try {
    const sa = JSON.parse(rawSa) as ServiceAccountKey;
    if (!sa.client_email || !sa.private_key) {
      throw new Error('GA4_SERVICE_ACCOUNT_JSON is missing client_email or private_key.');
    }

    const googleToken = await getGoogleAccessToken(sa);

    const [realtime, today, week, topPagesRes, devicesRes] = await Promise.all([
      runGaEndpoint(propertyId, 'runRealtimeReport', googleToken, {
        metrics: [{ name: 'activeUsers' }],
      }),
      runGaEndpoint(propertyId, 'runReport', googleToken, {
        dateRanges: [{ startDate: 'today', endDate: 'today' }],
        metrics: [{ name: 'activeUsers' }, { name: 'screenPageViews' }],
      }),
      runGaEndpoint(propertyId, 'runReport', googleToken, {
        dateRanges: [{ startDate: '7daysAgo', endDate: 'today' }],
        metrics: [{ name: 'activeUsers' }, { name: 'screenPageViews' }, { name: 'sessions' }],
      }),
      runGaEndpoint(propertyId, 'runReport', googleToken, {
        dateRanges: [{ startDate: '7daysAgo', endDate: 'today' }],
        dimensions: [{ name: 'pagePath' }],
        metrics: [{ name: 'screenPageViews' }],
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
        limit: 6,
      }),
      runGaEndpoint(propertyId, 'runReport', googleToken, {
        dateRanges: [{ startDate: '7daysAgo', endDate: 'today' }],
        dimensions: [{ name: 'deviceCategory' }],
        metrics: [{ name: 'activeUsers' }],
        orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }],
        limit: 5,
      }),
    ]);

    const topPages = (topPagesRes.rows || []).map((row) => ({
      path: String(row.dimensionValues?.[0]?.value || '/'),
      views: Number(row.metricValues?.[0]?.value || 0),
    }));

    const devices = (devicesRes.rows || []).map((row) => ({
      device: String(row.dimensionValues?.[0]?.value || 'other'),
      users: Number(row.metricValues?.[0]?.value || 0),
    }));

    return jsonResponse(
      {
        ok: true,
        configured: true,
        fetchedAt: new Date().toISOString(),
        realtimeActiveUsers: metricNum(realtime, 0, 0),
        today: {
          activeUsers: metricNum(today, 0, 0),
          pageViews: metricNum(today, 0, 1),
        },
        last7Days: {
          activeUsers: metricNum(week, 0, 0),
          pageViews: metricNum(week, 0, 1),
          sessions: metricNum(week, 0, 2),
        },
        topPages,
        devices,
      },
      200,
      cors,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch Google Analytics.';
    return jsonResponse({ ok: false, configured: true, error: message }, 502, cors);
  }
});
