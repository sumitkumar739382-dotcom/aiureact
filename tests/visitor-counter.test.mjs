import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

describe('Public footer visitor counter', () => {
  it('defines idempotent migration 0027 synced in setup_all.sql with RLS and atomic RPC', () => {
    const mig = fs.readFileSync('supabase/migrations/0027_site_visitor_counter.sql', 'utf8');
    const setup = fs.readFileSync('supabase/setup_all.sql', 'utf8');

    for (const sql of [mig, setup]) {
      assert.match(sql, /create table if not exists public\.site_stats/i);
      assert.match(sql, /alter table public\.site_stats enable row level security/i);
      assert.match(sql, /revoke all on table public\.site_stats from public, anon, authenticated/i);
      assert.match(sql, /create or replace function public\.increment_site_visits\(\)/i);
      assert.match(sql, /security definer/i);
      assert.match(sql, /set search_path = public/i);
      assert.match(sql, /grant execute on function public\.increment_site_visits\(\) to anon, authenticated, service_role/i);
    }
  });

  it('deduplicates increments per session and renders in Layout footer without inline styles', () => {
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    const layout = fs.readFileSync('src/components/Layout.tsx', 'utf8');
    const css = fs.readFileSync('src/styles/style.css', 'utf8');

    assert.match(api, /export function fetchOrIncrementSiteVisits/);
    assert.match(api, /kym_2027_visit_counted/);
    assert.match(api, /\/rest\/v1\/rpc\/increment_site_visits/);
    assert.match(api, /\/rest\/v1\/site_stats\?id=eq\.main/);
    assert.match(layout, /fetchOrIncrementSiteVisits/);
    assert.match(layout, /footer-visitor-count/);
    assert.doesNotMatch(layout, /style=\{\{/);
    assert.match(css, /\.footer-visitor-count\s*\{/);
  });
});
