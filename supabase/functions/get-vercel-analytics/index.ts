// Supabase Edge Function: get-vercel-analytics
// Queries Vercel's official Web Analytics REST API server-side so VERCEL_TOKEN
// is never exposed to the browser.
//
// Authorization:
//   Requires a valid Supabase Auth Bearer token belonging to an active staff
//   member in public.staff (super_admin, organiser, tech_volunteer, or volunteer).
//
// Required Edge Function secrets (for live data):
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   VERCEL_TOKEN         (Vercel Access Token with read access to the project)
//   VERCEL_PROJECT_ID    (Project ID, e.g. prj_...)
// Optional secrets:
//   VERCEL_TEAM_ID       (Team ID, e.g. team_..., required for team-owned projects)
//   VERCEL_TEAM_SLUG     (Team slug, alternative to VERCEL_TEAM_ID)
//   ALLOWED_ORIGINS      (comma-separated, defaults to "https://youthfestbhu.vercel.app")

const ALLOWED_ROLES = new Set(['super_admin', 'organiser', 'tech_volunteer', 'volunteer']);
const VERCEL_API_BASE = 'https://api.vercel.com';
const CACHE_TTL_MS = 60_000;
const REQUEST_TIMEOUT_MS = 10_000;

type RangeKey = '24h' | '7d' | '30d';

interface CachedEntry {
  expiresAt: number;
  payload: unknown;
}

const responseCache = new Map<string, CachedEntry>();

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
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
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
  if (!staffRow || staffRow.disabled || !ALLOWED_ROLES.has(String(staffRow.role || ''))) {
    return { ok: false, status: 403, error: 'Active staff access is required to view analytics.' };
  }

  return { ok: true, userId };
}

function parseRange(raw: string | null): RangeKey {
  if (raw === '24h' || raw === '7d' || raw === '30d') return raw;
  return '7d';
}

function computeWindow(range: RangeKey): {
  since: string;
  until: string;
  countUntil: string;
  granularity: 'hour' | 'day';
} {
  const nowDate = new Date();
  const now = nowDate.getTime();
  const ms =
    range === '24h'
      ? 24 * 60 * 60 * 1000
      : range === '30d'
        ? 30 * 24 * 60 * 60 * 1000
        : 7 * 24 * 60 * 60 * 1000;
  // Vercel's /visits/count truncates `until` down to 00:00:00Z of that day,
  // which drops all of today's traffic unless we pass the next UTC midnight.
  const nextUtcMidnight = new Date(
    Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate() + 1, 0, 0, 0, 0),
  ).toISOString();
  return {
    since: new Date(now - ms).toISOString(),
    until: nowDate.toISOString(),
    countUntil: nextUtcMidnight,
    granularity: range === '24h' ? 'hour' : 'day',
  };
}

interface VercelErrorPayload {
  error?: { code?: string; message?: string };
}

class VercelApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function vercelGet(
  path: string,
  params: Record<string, string | number | undefined>,
  token: string,
): Promise<unknown> {
  const url = new URL(`${VERCEL_API_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errObj = (body as VercelErrorPayload)?.error;
      throw new VercelApiError(
        res.status,
        String(errObj?.code || 'vercel_api_error'),
        String(errObj?.message || `Vercel API request failed (${res.status}).`),
      );
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

function toNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
}

function extractRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)) {
    return (payload as { data: Record<string, unknown>[] }).data;
  }
  return [];
}

function mapSeriesRows(payload: unknown): Array<{ label: string; pageviews: number; visitors: number }> {
  return extractRows(payload)
    .map((row) => ({
      label: String(row.timestamp ?? row.groupId ?? row.day ?? row.hour ?? row.key ?? ''),
      pageviews: toNumber(row.pageviews ?? row.total ?? 0),
      visitors: toNumber(row.visitors ?? row.devices ?? 0),
    }))
    .filter((r) => Boolean(r.label));
}

function mapBreakdownRows(
  payload: unknown,
  field: 'requestPath' | 'deviceType' | 'country',
): Array<{ label: string; pageviews: number; visitors: number }> {
  return extractRows(payload)
    .map((row) => ({
      label: String(row[field] ?? row.groupId ?? row.key ?? 'Unknown') || 'Unknown',
      pageviews: toNumber(row.pageviews ?? row.total ?? 0),
      visitors: toNumber(row.visitors ?? row.devices ?? 0),
    }))
    .sort((a, b) => b.pageviews - a.pageviews);
}

Deno.serve(async (req: Request) => {
  const cors = buildCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }
  if (req.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed.' }, 405, cors);
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'Server authentication is not configured.' }, 500, cors);
  }

  const auth = await authorizeStaff(req, supabaseUrl, serviceKey, anonKey);
  if (!auth.ok) {
    return jsonResponse({ error: auth.error }, auth.status, cors);
  }

  const url = new URL(req.url);
  const range = parseRange(url.searchParams.get('range'));
  const forceRefresh = url.searchParams.get('refresh') === '1';

  const vercelToken = (Deno.env.get('VERCEL_TOKEN') || '').trim();
  const projectId = (Deno.env.get('VERCEL_PROJECT_ID') || '').trim();
  const teamId = (Deno.env.get('VERCEL_TEAM_ID') || '').trim();
  const teamSlug = (Deno.env.get('VERCEL_TEAM_SLUG') || '').trim();

  if (!vercelToken || !projectId) {
    return jsonResponse(
      {
        configured: false,
        enabled: false,
        range,
        message: 'Set VERCEL_TOKEN and VERCEL_PROJECT_ID (plus VERCEL_TEAM_ID for team projects) in Supabase Edge Function secrets to display live Vercel Web Analytics.',
      },
      200,
      cors,
    );
  }

  const cacheKey = `${projectId}:${teamId || teamSlug || 'personal'}:${range}`;
  const cached = responseCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return jsonResponse(cached.payload, 200, cors);
  }

  const { since, until, countUntil, granularity } = computeWindow(range);
  const scopeParams: Record<string, string | undefined> = {
    projectId,
    ...(teamId ? { teamId } : teamSlug ? { slug: teamSlug } : {}),
  };

  try {
    const [countRaw, seriesRaw, pagesRaw, devicesRaw, countriesRaw] = await Promise.all([
      vercelGet(
        '/v1/query/web-analytics/visits/count',
        { ...scopeParams, since, until: countUntil },
        vercelToken,
      ),
      vercelGet(
        '/v1/query/web-analytics/visits/aggregate',
        { ...scopeParams, by: granularity, since, until, limit: 32 },
        vercelToken,
      ),
      vercelGet(
        '/v1/query/web-analytics/visits/aggregate',
        { ...scopeParams, by: 'requestPath', since, until, limit: 8 },
        vercelToken,
      ),
      vercelGet(
        '/v1/query/web-analytics/visits/aggregate',
        { ...scopeParams, by: 'deviceType', since, until, limit: 5 },
        vercelToken,
      ),
      vercelGet(
        '/v1/query/web-analytics/visits/aggregate',
        { ...scopeParams, by: 'country', since, until, limit: 6 },
        vercelToken,
      ),
    ]);

    const countData =
      countRaw && typeof countRaw === 'object' && 'data' in (countRaw as Record<string, unknown>)
        ? ((countRaw as { data: Record<string, unknown> }).data || {})
        : ((countRaw as Record<string, unknown>) || {});

    const series = mapSeriesRows(seriesRaw);
    const seriesPageviews = series.reduce((sum, pt) => sum + pt.pageviews, 0);
    const maxBucketVisitors = series.reduce((max, pt) => Math.max(max, pt.visitors), 0);
    const countPageviews = toNumber(countData.pageviews ?? countData.total ?? 0);
    const countVisitors = toNumber(countData.visitors ?? countData.devices ?? 0);
    const topPages = mapBreakdownRows(pagesRaw, 'requestPath');
    const breakdownPageviews = topPages.reduce((sum, row) => sum + row.pageviews, 0);

    // For rolling 24h, /visits/count snaps to UTC day boundaries, so prefer the
    // exact hourly sum to stay consistent with Top Pages / Devices / Countries.
    const totalPageviews =
      range === '24h'
        ? seriesPageviews || breakdownPageviews || countPageviews
        : countPageviews || seriesPageviews || breakdownPageviews;
    const totalVisitors = countVisitors || maxBucketVisitors;

    const payload = {
      configured: true,
      enabled: true,
      range,
      granularity,
      since,
      until,
      fetchedAt: new Date().toISOString(),
      totals: {
        pageviews: totalPageviews,
        visitors: totalVisitors,
      },
      series,
      topPages,
      devices: mapBreakdownRows(devicesRaw, 'deviceType'),
      countries: mapBreakdownRows(countriesRaw, 'country'),
    };

    responseCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      payload,
    });

    return jsonResponse(payload, 200, cors);
  } catch (err) {
    if (err instanceof VercelApiError && err.code === 'web_analytics_not_enabled') {
      return jsonResponse(
        {
          configured: true,
          enabled: false,
          range,
          message: 'Web Analytics is not enabled on this Vercel project yet. Enable it under Vercel Dashboard → Project → Analytics.',
        },
        200,
        cors,
      );
    }
    const status = err instanceof VercelApiError && err.status === 429 ? 429 : 502;
    const message =
      err instanceof VercelApiError
        ? err.status === 401 || err.status === 403
          ? 'Vercel token is invalid or lacks access to this project.'
          : err.status === 429
            ? 'Vercel API rate limit reached. Please try again in a minute.'
            : 'Could not load Vercel Web Analytics right now.'
        : 'Could not reach Vercel Web Analytics API.';
    return jsonResponse({ error: message }, status, cors);
  }
});
