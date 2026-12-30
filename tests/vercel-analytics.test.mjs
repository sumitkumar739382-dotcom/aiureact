import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

describe('Vercel Web Analytics Admin integration', () => {
  it('mounts AdminVercelAnalytics inside AdminPage without inline style props', () => {
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');
    const panel = fs.readFileSync('src/components/AdminVercelAnalytics.tsx', 'utf8');

    assert.match(admin, /import \{ AdminVercelAnalytics \} from '\.\.\/components\/AdminVercelAnalytics'/);
    assert.match(admin, /<AdminVercelAnalytics accessToken=\{accessToken\} \/>/);
    assert.doesNotMatch(panel, /style=\{\{/);
    assert.match(panel, /fetchVercelAnalytics/);
    assert.match(panel, /REFRESH_INTERVAL_MS = 60_000/);
  });

  it('keeps VERCEL_TOKEN server-side only inside the authenticated Edge Function', () => {
    const fn = fs.readFileSync('supabase/functions/get-vercel-analytics/index.ts', 'utf8');
    const api = fs.readFileSync('src/services/api.ts', 'utf8');

    assert.match(fn, /authorizeStaff/);
    assert.match(fn, /VERCEL_TOKEN/);
    assert.match(fn, /VERCEL_PROJECT_ID/);
    assert.match(fn, /\/v1\/query\/web-analytics\/visits\/count/);
    assert.match(fn, /\/v1\/query\/web-analytics\/visits\/aggregate/);
    assert.match(fn, /row\.timestamp/);
    assert.match(fn, /countUntil/);
    assert.match(fn, /web_analytics_not_enabled/);
    assert.match(api, /\/functions\/v1\/get-vercel-analytics/);
    assert.doesNotMatch(api, /VERCEL_TOKEN/);
  });
});
