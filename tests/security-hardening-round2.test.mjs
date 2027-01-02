import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { safeAppsScriptUrl } from '../src/utils/helpers.ts';

const TINY_JPEG_BASE64 = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
]).toString('base64');

function createHarness() {
  const files = [];
  let idCounter = 1;
  const users = {
    'tok-super': { id: 'u1', role: 'super_admin', disabled: false },
    'tok-org': { id: 'u2', role: 'organiser', disabled: false },
    'tok-vol': { id: 'u3', role: 'volunteer', disabled: false },
  };
  const makeIter = (items) => {
    let i = 0;
    return { hasNext: () => i < items.length, next: () => items[i++] };
  };
  const subFolders = [];
  const makeFolder = (id, name) => {
    const f = {
      getId: () => id,
      getName: () => name,
      getFiles: () => makeIter(files.filter((x) => !x._state.trashed && x._state.parents.includes(f))),
      getFolders: () => makeIter(id === 'root' ? subFolders : []),
      createFolder: (subName) => {
        const sub = makeFolder(`sub-${idCounter++}`, subName);
        subFolders.push(sub);
        return sub;
      },
      createFile: (blob) => {
        const state = {
          id: `file-${idCounter++}`,
          name: blob.name,
          mimeType: blob.mimeType,
          description: '',
          trashed: false,
          createdAt: new Date('2027-01-10T10:00:00.000Z'),
          parents: [f],
        };
        const api = {
          getId: () => state.id,
          getName: () => state.name,
          getMimeType: () => state.mimeType,
          getDescription: () => state.description,
          setDescription: (d) => { state.description = String(d); },
          getDateCreated: () => state.createdAt,
          setSharing: () => {},
          setTrashed: (v) => { state.trashed = Boolean(v); },
          getParents: () => makeIter(state.parents),
          _state: state,
        };
        files.push(api);
        return api;
      },
    };
    return f;
  };
  const root = makeFolder('root', 'Gallery');
  const cache = new Map();
  const sandbox = {
    console, Date, JSON, Math, Number, String, Boolean, Array, RegExp, parseInt, encodeURIComponent,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => {
          if (k === 'SUPABASE_URL') return 'https://example.supabase.co';
          if (k === 'SUPABASE_ANON_KEY') return 'anon';
          if (k === 'FOLDER_ID') return 'root';
          if (k === 'LNF_SHARED_SECRET') return 'secret-test-value-1234';
          return '';
        },
      }),
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { VIEW: 'VIEW' },
      getFolderById: () => root,
      getFoldersByName: () => makeIter([root]),
      createFolder: () => root,
      getFileById: (id) => {
        const hit = files.find((x) => x._state.id === id);
        if (!hit) throw new Error('missing');
        return hit;
      },
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        const tok = String(opts?.headers?.Authorization || '').replace(/^Bearer\s+/i, '');
        const u = users[tok];
        if (!u) return { getResponseCode: () => 401, getContentText: () => '{}' };
        if (String(url).includes('/auth/v1/user')) {
          return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ id: u.id }) };
        }
        if (String(url).includes('/rest/v1/staff')) {
          return { getResponseCode: () => 200, getContentText: () => JSON.stringify([{ role: u.role, disabled: u.disabled }]) };
        }
        if (String(url).includes('/rest/v1/rpc/is_staff_with')) {
          if (String(opts?.method || '').toLowerCase() !== 'post' || opts?.headers?.apikey !== 'anon') {
            return { getResponseCode: () => 401, getContentText: () => '{}' };
          }
          const body = JSON.parse(String(opts?.payload || '{}'));
          const allowed = !u.disabled && Array.isArray(body.roles) && body.roles.includes(u.role);
          return { getResponseCode: () => 200, getContentText: () => JSON.stringify(allowed) };
        }
        return { getResponseCode: () => 404, getContentText: () => '{}' };
      },
    },
    Utilities: {
      base64Decode: (b64) => Array.from(Buffer.from(b64, 'base64')),
      formatDate: () => '20270110_100000',
      getUuid: () => '12345678-aaaa-bbbb-cccc-ddddeeeeffff',
      newBlob: (bytes, mimeType, name) => ({ bytes, mimeType, name }),
    },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) || null, put: (k, v) => cache.set(k, v) }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (t) => ({ _t: t, setMimeType() { return this; }, getContent() { return this._t; } }),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('scripts/google_drive_gallery_script.gs', 'utf8'), sandbox);
  return {
    files,
    post: (payload) => JSON.parse(sandbox.doPost({ postData: { contents: JSON.stringify(payload) } }).getContent()),
  };
}

describe('Security hardening round 2 (Findings #3, #4, #5, #6)', () => {
  it('enforces fail-closed RPC-strict rate limiting in submit-help-query and submit-bug-report', () => {
    for (const file of [
      'supabase/functions/submit-help-query/index.ts',
      'supabase/functions/submit-bug-report/index.ts',
    ]) {
      const code = fs.readFileSync(file, 'utf8');
      assert.match(code, /if \(rpcRes\.status !== 404\)\s*\{\s*return false;\s*\}/);
      assert.match(code, /if \(!countRes\.ok\) return false;/);
      assert.match(code, /return recordRes\.ok;/);
      assert.doesNotMatch(code, /if \(!countRes\.ok\) return true;/);
    }
  });

  it('cleans up orphaned Lost & Found Drive files on 409, insert error, and admin delete', () => {
    const fn = fs.readFileSync('supabase/functions/submit-lost-found/index.ts', 'utf8');
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');

    assert.match(fn, /async function deleteDriveLostFoundFile/);
    assert.match(fn, /action:\s*'delete_lost_found'/);
    assert.equal((fn.match(/deleteOrphanedPhoto\(/g) || []).length, 3); // 1 definition + 2 calls (409 & !insertRes.ok)
    assert.match(api, /export async function adminDeleteLostFound\([\s\S]*?driveUrl\?: string/);
    assert.match(api, /deleteDriveItem\(safeDrive, driveFileId\)/);
    assert.match(admin, /adminDeleteLostFound\(accessToken, it\.id, it\.photoPath, driveUrl\)/);

    const h = createHarness();
    const lnf = h.post({
      action: 'submit_lost_found',
      lnfSecret: 'secret-test-value-1234',
      status: 'Lost',
      description: 'Blue wallet',
      contactName: 'Riya Sharma',
      contactPhone: '9876543210',
      base64: TINY_JPEG_BASE64,
    });
    assert.equal(lnf.ok, true);
    const gal = h.post({
      action: 'upload_gallery',
      token: 'tok-super',
      day: 1,
      caption: 'Stage',
      base64: TINY_JPEG_BASE64,
    });
    assert.equal(gal.ok, true);

    // Wrong secret rejected
    assert.equal(
      h.post({ action: 'delete_lost_found', lnfSecret: 'wrong', fileId: lnf.fileId }).ok,
      false,
    );
    // Shared secret CANNOT trash gallery files
    assert.deepEqual(
      h.post({ action: 'delete_lost_found', lnfSecret: 'secret-test-value-1234', fileId: gal.fileId }),
      { ok: false, error: 'Forbidden' },
    );
    // Valid secret trashes orphaned lost_and_found file
    assert.deepEqual(
      h.post({ action: 'delete_lost_found', lnfSecret: 'secret-test-value-1234', fileId: lnf.fileId }),
      { ok: true, fileId: lnf.fileId, deleted: true },
    );
  });

  it('restricts safeAppsScriptUrl strictly to script.google.com/macros/s/ and keeps Lost & Found PII out of Google Drive', () => {
    assert.equal(
      safeAppsScriptUrl('https://script.google.com/macros/s/AKfycb123/exec'),
      'https://script.google.com/macros/s/AKfycb123/exec',
    );
    assert.equal(safeAppsScriptUrl('https://script.googleusercontent.com/macros/echo?user=1'), '');
    assert.equal(safeAppsScriptUrl('https://script.google.com/home'), '');
    assert.equal(safeAppsScriptUrl('http://script.google.com/macros/s/AKfycb123/exec'), '');
    assert.equal(safeAppsScriptUrl('https://user:pass@script.google.com/macros/s/AKfycb123/exec'), '');

    const fn = fs.readFileSync('supabase/functions/submit-lost-found/index.ts', 'utf8');
    assert.match(fn, /u\.hostname !== 'script\.google\.com'/);
    assert.doesNotMatch(fn, /u\.hostname !== 'script\.googleusercontent\.com'/);
    assert.match(fn, /u\.pathname\.startsWith\('\/macros\/s\/'\)/);
    // Edge Function must never forward reporter PII or description to Google Drive
    const driveCallStart = fn.indexOf("action: 'submit_lost_found'");
    const driveCallBlock = fn.slice(driveCallStart, driveCallStart + 350);
    assert.doesNotMatch(driveCallBlock, /contactName|contactPhone|description:/);

    const h = createHarness();
    const res = h.post({
      action: 'submit_lost_found',
      lnfSecret: 'secret-test-value-1234',
      status: 'Found',
      description: 'Silver watch',
      contactName: 'Amit Verma',
      contactPhone: '9876543210',
      base64: TINY_JPEG_BASE64,
    });
    assert.equal(res.ok, true);
    const createdFile = h.files.find((f) => f._state.id === res.fileId);
    const storedMeta = JSON.parse(createdFile._state.description);
    assert.deepEqual(storedMeta, {
      category: 'lost_and_found',
      approved: false,
      status: 'Found',
    });

    for (const tok of ['tok-super', 'tok-org', 'tok-vol']) {
      const list = h.post({ action: 'list_admin', token: tok, category: 'lost_and_found' });
      assert.equal(list.images[0].contactName, undefined);
      assert.equal(list.images[0].contactPhone, undefined);
      assert.equal(list.images[0].description, undefined);
    }

    // One-time scrub helper strips legacy PII from existing Lost & Found files without touching gallery files
    const gal = h.post({ action: 'upload_gallery', token: 'tok-super', day: 1, caption: 'Main Stage', base64: TINY_JPEG_BASE64 });
    createdFile.setDescription(JSON.stringify({
      category: 'lost_and_found',
      approved: true,
      status: 'Lost',
      description: 'Legacy secret desc',
      contactName: 'Legacy User',
      contactPhone: '9999988888',
    }));
    const gs = fs.readFileSync('scripts/google_drive_gallery_script.gs', 'utf8');
    assert.match(gs, /function scrubExistingLostFoundMetadata\(\)/);
    const scrubCtx = {
      console, Date, JSON, Math, Number, String, Boolean, Array, RegExp, parseInt, encodeURIComponent,
      PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k === 'FOLDER_ID' ? 'root' : '') }) },
      DriveApp: {
        Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
        Permission: { VIEW: 'VIEW' },
        getFolderById: () => ({
          getId: () => 'root',
          getFiles: () => {
            let i = 0;
            return { hasNext: () => i < h.files.length, next: () => h.files[i++] };
          },
          getFolders: () => ({ hasNext: () => false, next: () => null }),
        }),
      },
      Utilities: {},
      LockService: {},
      CacheService: {},
      ContentService: {},
    };
    vm.createContext(scrubCtx);
    vm.runInContext(gs, scrubCtx);
    assert.equal(scrubCtx.scrubExistingLostFoundMetadata(), 1);
    assert.deepEqual(JSON.parse(createdFile._state.description), {
      category: 'lost_and_found',
      approved: true,
      status: 'Lost',
    });
    const galFile = h.files.find((f) => f._state.id === gal.fileId);
    assert.equal(JSON.parse(galFile._state.description).caption, 'Main Stage');
  });

  it('wires super_admin TOTP MFA enrollment and challenge gate without inline styles', () => {
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    const mfaPanel = fs.readFileSync('src/components/AdminMfaPanel.tsx', 'utf8');
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');

    assert.match(api, /export function getSessionAal/);
    assert.match(api, /export async function fetchStaffMfaStatus/);
    assert.match(api, /export async function enrollStaffTotp/);
    assert.match(api, /export async function verifyStaffTotp/);
    assert.match(api, /export async function unenrollStaffTotp/);
    assert.match(api, /\^data:image\\\/\(/);
    assert.doesNotMatch(mfaPanel, /style=\{\{/);
    assert.match(admin, /<AdminMfaChallenge/);
    assert.match(admin, /<AdminMfaSetupCard/);
    assert.match(admin, /verifiedMfaFactor && mfaStatus\?\.aal !== 'aal2'/);
  });
});
