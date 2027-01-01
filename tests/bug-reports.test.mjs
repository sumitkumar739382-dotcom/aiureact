import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

describe('Footer Bug Reports (super_admin only)', () => {
  it('defines idempotent migration 0028 synced in setup_all.sql with super_admin-only RLS', () => {
    const mig = fs.readFileSync('supabase/migrations/0028_bug_reports.sql', 'utf8');
    const setup = fs.readFileSync('supabase/setup_all.sql', 'utf8');

    for (const sql of [mig, setup]) {
      assert.match(sql, /create table if not exists public\.bug_reports/i);
      assert.match(sql, /alter table public\.bug_reports enable row level security/i);
      assert.match(sql, /revoke all on table public\.bug_reports from public, anon, authenticated/i);
      assert.match(sql, /create policy "Super admin read bug_reports"/i);
      assert.match(sql, /create policy "Super admin update bug_reports"/i);
      assert.match(sql, /create policy "Super admin delete bug_reports"/i);
      assert.match(sql, /grant execute on function public\.submit_bug_report\(text, text, text, text, text, text\) to service_role/i);
    }
  });

  it('verifies Turnstile server-side in submit-bug-report Edge Function and wires footer + AdminPage', () => {
    const fn = fs.readFileSync('supabase/functions/submit-bug-report/index.ts', 'utf8');
    const layout = fs.readFileSync('src/components/Layout.tsx', 'utf8');
    const modal = fs.readFileSync('src/components/BugReportModal.tsx', 'utf8');
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');
    const api = fs.readFileSync('src/services/api.ts', 'utf8');

    assert.match(fn, /turnstile\/v0\/siteverify/);
    assert.match(fn, /check_lost_found_rate_limit/);
    assert.match(layout, /Report a Bug/);
    assert.match(layout, /<BugReportModal/);
    assert.match(modal, /submitBugReport/);
    assert.match(modal, /turnstileToken/);
    assert.match(modal, /window\.turnstile\.remove/);
    assert.doesNotMatch(modal, /style=\{\{/);
    assert.match(api, /\/functions\/v1\/submit-bug-report/);
    assert.match(api, /export async function adminFetchBugReports/);
    assert.match(admin, /activeTab === 'bug_reports' && RoleGuard\.canManageBugReports/);
  });
});
