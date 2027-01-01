import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RoleGuard } from '../src/utils/helpers.ts';

describe('RoleGuard permissions', () => {
  it('grants full control including live_status only to super_admin', () => {
    assert.equal(RoleGuard.canAccessAdmin('super_admin', false), true);
    assert.equal(RoleGuard.canManageAll('super_admin', false), true);
    assert.equal(RoleGuard.canManageStaff('super_admin', false), true);
    assert.equal(RoleGuard.canPostNotices('super_admin', false), true);
    assert.equal(RoleGuard.canManageNotices('super_admin', false), true);
    assert.equal(RoleGuard.canManageDailyBites('super_admin', false), true);
    assert.equal(RoleGuard.canViewLostFound('super_admin', false), true);
    assert.equal(RoleGuard.canManageLostFound('super_admin', false), true);
    assert.equal(RoleGuard.canViewQueries('super_admin', false), true);
    assert.equal(RoleGuard.canManageQueries('super_admin', false), true);
    assert.equal(RoleGuard.canManageBugReports('super_admin', false), true);
    assert.equal(RoleGuard.canManageLiveStatus('super_admin', false), true);
    assert.equal(RoleGuard.canUploadGallery('super_admin', false), true);
    assert.equal(RoleGuard.canDeleteGallery('super_admin', false), true);
    assert.equal(RoleGuard.canChangeOwnPassword('super_admin', false), true);
    assert.equal(RoleGuard.mustForcePasswordChange('super_admin', true), true);
    assert.deepEqual(RoleGuard.allowedAdminTabs('super_admin', false), [
      'live_status',
      'notices',
      'daily_bites',
      'events',
      'venues',
      'gallery',
      'lost_found',
      'queries',
      'bug_reports',
      'contacts',
      'staff',
      'audit',
    ]);
  });

  it('restricts organiser to posting notices, managing Daily Bites, and viewing Lost & Found', () => {
    assert.equal(RoleGuard.canAccessAdmin('organiser', false), true);
    assert.equal(RoleGuard.canPostNotices('organiser', false), true);
    assert.equal(RoleGuard.canManageNotices('organiser', false), false);
    assert.equal(RoleGuard.canManageDailyBites('organiser', false), true);
    assert.equal(RoleGuard.canViewLostFound('organiser', false), true);
    assert.equal(RoleGuard.canManageLostFound('organiser', false), false);
    assert.equal(RoleGuard.canViewQueries('organiser', false), true);
    assert.equal(RoleGuard.canManageQueries('organiser', false), false);
    assert.equal(RoleGuard.canManageBugReports('organiser', false), false);
    assert.equal(RoleGuard.canManageLiveStatus('organiser', false), false);
    assert.equal(RoleGuard.canUploadGallery('organiser', false), false);
    assert.equal(RoleGuard.canDeleteGallery('organiser', false), false);
    assert.equal(RoleGuard.canManageStaff('organiser', false), false);
    assert.equal(RoleGuard.canManageAll('organiser', false), false);
    assert.equal(RoleGuard.canChangeOwnPassword('organiser', false), true);
    assert.deepEqual(RoleGuard.allowedAdminTabs('organiser', false), ['notices', 'daily_bites', 'lost_found', 'queries']);
  });

  it('allows tech_volunteer to manage live_status and upload gallery photos only', () => {
    assert.equal(RoleGuard.canAccessAdmin('tech_volunteer', false), true);
    assert.equal(RoleGuard.canManageLiveStatus('tech_volunteer', false), true);
    assert.equal(RoleGuard.canUploadGallery('tech_volunteer', false), true);
    assert.equal(RoleGuard.canDeleteGallery('tech_volunteer', false), false);
    assert.equal(RoleGuard.canPostNotices('tech_volunteer', false), false);
    assert.equal(RoleGuard.canManageDailyBites('tech_volunteer', false), false);
    assert.equal(RoleGuard.canViewLostFound('tech_volunteer', false), true);
    assert.equal(RoleGuard.canManageLostFound('tech_volunteer', false), false);
    assert.equal(RoleGuard.canViewQueries('tech_volunteer', false), true);
    assert.equal(RoleGuard.canManageQueries('tech_volunteer', false), false);
    assert.equal(RoleGuard.canManageBugReports('tech_volunteer', false), false);
    assert.equal(RoleGuard.canManageStaff('tech_volunteer', false), false);
    assert.equal(RoleGuard.canChangeOwnPassword('tech_volunteer', false), true);
    assert.deepEqual(RoleGuard.allowedAdminTabs('tech_volunteer', false), ['live_status', 'gallery', 'lost_found', 'queries']);
  });

  it('restricts volunteer to viewing Lost & Found with no forced or self password change', () => {
    assert.equal(RoleGuard.canAccessAdmin('volunteer', false), true);
    assert.equal(RoleGuard.canViewLostFound('volunteer', false), true);
    assert.equal(RoleGuard.canManageLostFound('volunteer', false), false);
    assert.equal(RoleGuard.canViewQueries('volunteer', false), true);
    assert.equal(RoleGuard.canManageQueries('volunteer', false), false);
    assert.equal(RoleGuard.canManageBugReports('volunteer', false), false);
    assert.equal(RoleGuard.canManageLiveStatus('volunteer', false), false);
    assert.equal(RoleGuard.canPostNotices('volunteer', false), false);
    assert.equal(RoleGuard.canManageDailyBites('volunteer', false), false);
    assert.equal(RoleGuard.canUploadGallery('volunteer', false), false);
    assert.equal(RoleGuard.canDeleteGallery('volunteer', false), false);
    assert.equal(RoleGuard.canManageStaff('volunteer', false), false);
    assert.equal(RoleGuard.canChangeOwnPassword('volunteer', false), false);
    assert.equal(RoleGuard.mustForcePasswordChange('volunteer', true), false);
    assert.deepEqual(RoleGuard.allowedAdminTabs('volunteer', false), ['lost_found', 'queries']);
  });

  it('denies legacy roles, unknown roles, and disabled accounts', () => {
    for (const role of ['developer', 'official', 'guest', '']) {
      assert.equal(RoleGuard.canAccessAdmin(role, false), false, `role=${role} should be denied`);
      assert.equal(RoleGuard.canManageDailyBites(role, false), false);
      assert.deepEqual(RoleGuard.allowedAdminTabs(role, false), []);
    }
    for (const role of ['super_admin', 'organiser', 'tech_volunteer', 'volunteer']) {
      assert.equal(RoleGuard.canAccessAdmin(role, true), false, `disabled ${role} should be denied`);
      assert.equal(RoleGuard.canManageStaff(role, true), false);
      assert.equal(RoleGuard.canManageDailyBites(role, true), false);
      assert.equal(RoleGuard.canManageLiveStatus(role, true), false);
      assert.equal(RoleGuard.canUploadGallery(role, true), false);
      assert.equal(RoleGuard.canViewLostFound(role, true), false);
      assert.deepEqual(RoleGuard.allowedAdminTabs(role, true), []);
    }
  });
});

describe('Security policies, CSP, and privacy guarantees', () => {
  it('migration 0011 migrates legacy roles and enforces DB/storage policies', () => {
    const sql = fs.readFileSync('supabase/migrations/0011_roles_lost_found_gallery.sql', 'utf8');
    assert.match(sql, /update public\.staff set role = 'super_admin' where role = 'developer'/i);
    assert.match(sql, /update public\.staff set role = 'organiser' where role = 'official'/i);
    assert.match(sql, /create unique index if not exists staff_single_volunteer/i);
    assert.match(sql, /staff_volunteer_no_forced_pw/i);
    assert.match(sql, /revoke all on table public\.lost_found_items from public, anon/i);
    assert.match(sql, /revoke insert on table public\.lost_found_items from authenticated/i);
    assert.match(sql, /'lost-found',\s*'lost-found',\s*false/i);
    assert.match(sql, /array\['tech_volunteer',\s*'super_admin'\]/i);
    assert.match(sql, /array\['volunteer',\s*'organiser',\s*'super_admin'\]/i);
  });

  it('Edge Function verifies Turnstile, rate limits, checks magic bytes, and hides PII on GET', () => {
    const fn = fs.readFileSync('supabase/functions/submit-lost-found/index.ts', 'utf8');
    assert.match(fn, /challenges\.cloudflare\.com\/turnstile\/v0\/siteverify/);
    assert.match(fn, /lost_found_rate_limits/);
    assert.match(fn, /detectImageType/);
    assert.match(fn, /deleteStorageObject/);
    const getSection = fn.split("if (req.method === 'GET')")[1].split("if (req.method !== 'POST')")[0];
    assert.doesNotMatch(getSection, /reporter_name/);
    assert.doesNotMatch(getSection, /reporter_phone/);
    assert.match(getSection, /kind=eq\.lost&status=eq\.open/);
  });

  it('public Lost & Found page never renders reporter name/phone and cleans up Turnstile widget', () => {
    const src = fs.readFileSync('src/pages/LostFoundPage.tsx', 'utf8');
    assert.doesNotMatch(src, /fetchDriveImages|submitLostFound\(|driveUrl/);
    assert.doesNotMatch(src, /it\.reporterName|it\.reporterPhone|it\.contactName|it\.contactPhone/);
    assert.match(src, /fetchPublicLostItems/);
    assert.match(src, /submitLostFoundReport/);
    assert.match(src, /turnstile\?\.remove|turnstile\.remove/);
  });

  it('vercel.json CSP allows Cloudflare Turnstile cleanly', () => {
    const cfg = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
    const csp = cfg.headers[0].headers.find((h) => h.key === 'Content-Security-Policy')?.value || '';
    assert.match(csp, /script-src[^;]*https:\/\/challenges\.cloudflare\.com/);
    assert.match(csp, /frame-src[^;]*https:\/\/challenges\.cloudflare\.com/);
    assert.match(csp, /connect-src[^;]*https:\/\/challenges\.cloudflare\.com/);
  });
});
