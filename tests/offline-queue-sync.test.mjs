import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

describe('Offline-capable forms and admin sync queue', () => {
  it('defines migration 0029 idempotency keys synced in setup_all.sql', () => {
    const mig = fs.readFileSync('supabase/migrations/0029_offline_sync_idempotency.sql', 'utf8');
    const setup = fs.readFileSync('supabase/setup_all.sql', 'utf8');

    for (const sql of [mig, setup]) {
      for (const table of ['help_queries', 'bug_reports', 'lost_found_items', 'notices', 'performances']) {
        assert.match(sql, new RegExp(`alter table public\\.${table}[\\s\\S]*?client_request_id uuid`, 'i'));
        assert.match(sql, new RegExp(`create unique index if not exists ${table}_client_request_id_key`, 'i'));
      }
    }
  });

  it('enforces Turnstile verification and UUID idempotency in all public Edge Functions', () => {
    for (const fnPath of [
      'supabase/functions/submit-help-query/index.ts',
      'supabase/functions/submit-bug-report/index.ts',
      'supabase/functions/submit-lost-found/index.ts',
    ]) {
      const code = fs.readFileSync(fnPath, 'utf8');
      assert.match(code, /verifyTurnstile/);
      assert.match(code, /client_request_id/);
      assert.match(code, /duplicate:\s*true/);
    }
  });

  it('stores offline queue in IndexedDB with 5 states, Web Locks, and zero Turnstile token storage', () => {
    const queue = fs.readFileSync('src/services/offlineQueue.ts', 'utf8');
    const panel = fs.readFileSync('src/components/OfflineSyncPanel.tsx', 'utf8');

    for (const status of ['pending_sync', 'awaiting_verification', 'synced', 'failed', 'duplicate']) {
      assert.match(queue, new RegExp(`'${status}'`));
    }
    assert.match(queue, /indexedDB\.open/);
    assert.match(queue, /navigator\.locks/);
    assert.match(queue, /lk\.includes\('turnstile'\)/);
    assert.match(queue, /This is not a confirmed submission\./);
    assert.doesNotMatch(panel, /style=\{\{/);
    assert.match(panel, /challenges\.cloudflare\.com\/turnstile/);
  });

  it('wires offline queue into HelpPage, BugReportModal, LostFoundPage, AdminPage, and AdminLiveStatusTab', () => {
    for (const file of [
      'src/pages/HelpPage.tsx',
      'src/components/BugReportModal.tsx',
      'src/pages/LostFoundPage.tsx',
      'src/pages/AdminPage.tsx',
      'src/components/AdminLiveStatusTab.tsx',
    ]) {
      const code = fs.readFileSync(file, 'utf8');
      assert.match(code, /enqueueOfflineItem/);
      assert.match(code, /isLikelyOfflineError/);
    }
  });
});
