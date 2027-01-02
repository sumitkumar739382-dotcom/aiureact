import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Minimal valid 16-byte JPEG header (FF D8 FF E0 ...)
const TINY_JPEG_BYTES = [
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
];
const TINY_JPEG_BASE64 = Buffer.from(TINY_JPEG_BYTES).toString('base64');

function createAppsScriptHarness({ usersByToken = {} } = {}) {
  const files = [];
  let idCounter = 1;

  const makeIterator = (items) => {
    let idx = 0;
    return {
      hasNext: () => idx < items.length,
      next: () => items[idx++],
    };
  };

  const makeFileRecord = (name, blob, folderObj) => {
    const fileId = `file-${idCounter++}`;
    const state = {
      id: fileId,
      name,
      mimeType: blob.mimeType,
      description: '',
      trashed: false,
      sharing: null,
      createdAt: new Date('2027-01-10T10:00:00.000Z'),
      parents: [folderObj],
    };
    const fileApi = {
      getId: () => state.id,
      getName: () => state.name,
      getMimeType: () => state.mimeType,
      getDescription: () => state.description,
      setDescription: (d) => { state.description = String(d); },
      getDateCreated: () => state.createdAt,
      setSharing: (access, perm) => { state.sharing = { access, perm }; },
      setTrashed: (val) => { state.trashed = Boolean(val); },
      getParents: () => makeIterator(state.parents),
      _state: state,
    };
    files.push(fileApi);
    return fileApi;
  };

  const subFolders = [];
  const makeFolder = (id, name) => {
    const folderApi = {
      getId: () => id,
      getName: () => name,
      getFiles: () => makeIterator(files.filter((f) => !f._state.trashed && f._state.parents.includes(folderApi))),
      getFolders: () => makeIterator(id === 'root-folder' ? subFolders : []),
      createFolder: (subName) => {
        const sub = makeFolder(`sub-${idCounter++}`, subName);
        subFolders.push(sub);
        return sub;
      },
      createFile: (blob) => makeFileRecord(blob.name, blob, folderApi),
    };
    return folderApi;
  };

  const rootFolder = makeFolder('root-folder', 'Kashi_Yuva_Mahotsav_Gallery');
  const cacheStore = new Map();

  const sandbox = {
    console,
    Date,
    JSON,
    Math,
    Number,
    String,
    Boolean,
    Array,
    RegExp,
    parseInt,
    encodeURIComponent,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => {
          if (k === 'SUPABASE_URL') return 'https://example.supabase.co';
          if (k === 'SUPABASE_ANON_KEY') return 'anon-key';
          if (k === 'FOLDER_ID') return 'root-folder';
          return '';
        },
      }),
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { VIEW: 'VIEW' },
      getFolderById: () => rootFolder,
      getFoldersByName: () => makeIterator([rootFolder]),
      createFolder: () => rootFolder,
      getFileById: (id) => {
        const found = files.find((f) => f._state.id === id);
        if (!found) throw new Error('File not found');
        return found;
      },
    },
    UrlFetchApp: {
      fetch: (url, opts) => {
        const auth = String(opts?.headers?.Authorization || '');
        const token = auth.replace(/^Bearer\s+/i, '');
        const record = usersByToken[token];
        if (!record) {
          return { getResponseCode: () => 401, getContentText: () => '{}' };
        }
        if (String(url).includes('/auth/v1/user')) {
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify({ id: record.id }),
          };
        }
        if (String(url).includes('/rest/v1/staff')) {
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify([{ role: record.role, disabled: Boolean(record.disabled) }]),
          };
        }
        if (String(url).includes('/rest/v1/rpc/is_staff_with')) {
          if (String(opts?.method || '').toLowerCase() !== 'post') {
            return { getResponseCode: () => 405, getContentText: () => '{}' };
          }
          if (opts?.headers?.apikey !== 'anon-key') {
            return { getResponseCode: () => 401, getContentText: () => '{}' };
          }
          const body = JSON.parse(String(opts?.payload || '{}'));
          const allowed = !record.disabled && Array.isArray(body.roles) && body.roles.includes(record.role);
          const result = Object.prototype.hasOwnProperty.call(record, 'isStaffWith')
            ? record.isStaffWith
            : allowed;
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify(result),
          };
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
    LockService: {
      getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => cacheStore.get(k) || null,
        put: (k, v) => { cacheStore.set(k, v); },
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text) => ({
        _text: text,
        setMimeType() { return this; },
        getContent() { return this._text; },
      }),
    },
  };

  const scriptSource = fs.readFileSync('scripts/google_drive_gallery_script.gs', 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(scriptSource, sandbox);

  const post = (payload) => {
    const out = sandbox.doPost({ postData: { contents: JSON.stringify(payload) } });
    return JSON.parse(out.getContent());
  };
  const get = (parameter = {}) => {
    const out = sandbox.doGet({ parameter });
    return JSON.parse(out.getContent());
  };

  return { post, get, files };
}

describe('Gallery RLS migrations, setup_all.sql, and Google Drive role enforcement', () => {
  it('migration 0018 adds status column with default pending before the featured index', () => {
    const sql = fs.readFileSync('supabase/migrations/0018_gallery_featured.sql', 'utf8');
    const statusMatch = sql.match(
      /add\s+column\s+if\s+not\s+exists\s+status\s+text\s+not\s+null\s+default\s+'pending'\s+check\s*\(\s*status\s+in\s*\(\s*'pending'\s*,\s*'approved'\s*\)\s*\)/i,
    );
    const indexMatch = sql.match(/create\s+index\s+if\s+not\s+exists\s+idx_gallery_images_featured_approved/i);
    assert.ok(statusMatch, 'Expected status column with check constraint in 0018_gallery_featured.sql');
    assert.ok(indexMatch, 'Expected featured approved index in 0018_gallery_featured.sql');
    assert.ok(
      statusMatch.index < indexMatch.index,
      'status column must be added before idx_gallery_images_featured_approved is created',
    );
  });

  it('migration 0022 is uniquely numbered, idempotent, updates SELECT/INSERT policies only', () => {
    const files = fs.readdirSync('supabase/migrations');
    const prefix0022 = files.filter((f) => f.startsWith('0022_'));
    assert.deepEqual(prefix0022, ['0022_gallery_images_rls.sql']);

    const sql = fs.readFileSync('supabase/migrations/0022_gallery_images_rls.sql', 'utf8');
    assert.match(sql, /drop\s+policy\s+if\s+exists\s+"Public read gallery_images"\s+on\s+public\.gallery_images/i);
    assert.match(sql, /drop\s+policy\s+if\s+exists\s+"Read approved gallery_images"\s+on\s+public\.gallery_images/i);
    assert.match(sql, /drop\s+policy\s+if\s+exists\s+"Staff read pending gallery_images"\s+on\s+public\.gallery_images/i);
    assert.match(sql, /drop\s+policy\s+if\s+exists\s+"Staff insert gallery_images"\s+on\s+public\.gallery_images/i);

    assert.match(
      sql,
      /create\s+policy\s+"Read approved gallery_images"\s+on\s+public\.gallery_images\s+for\s+select\s+to\s+anon,\s*authenticated\s+using\s*\(\s*status\s*=\s*'approved'\s*\)/i,
    );
    assert.match(
      sql,
      /create\s+policy\s+"Staff read pending gallery_images"\s+on\s+public\.gallery_images\s+for\s+select\s+to\s+authenticated\s+using\s*\(\s*public\.is_staff_with\(array\['super_admin'\]\)\s+or\s*\(\s*created_by\s*=\s*auth\.uid\(\)\s+and\s+public\.is_staff_with\(array\['tech_volunteer'\]\)\s*\)\s*\)/i,
    );
    assert.match(
      sql,
      /create\s+policy\s+"Staff insert gallery_images"\s+on\s+public\.gallery_images\s+for\s+insert\s+to\s+authenticated\s+with\s+check\s*\(\s*public\.is_staff_with\(array\['super_admin'\]\)\s+or\s*\(\s*public\.is_staff_with\(array\['tech_volunteer'\]\)\s+and\s+status\s*=\s*'pending'\s+and\s+created_by\s*=\s*auth\.uid\(\)\s*\)\s*\)/i,
    );

    // Must not modify UPDATE or DELETE policies
    assert.doesNotMatch(sql, /\bfor\s+(update|delete|all)\b/i);
    assert.doesNotMatch(sql, /Super admin (update|delete) gallery_images/i);
  });

  it('setup_all.sql matches gallery_images schema, index, and SELECT/INSERT policies', () => {
    const setup = fs.readFileSync('supabase/setup_all.sql', 'utf8');

    // Table schema includes status and featured
    assert.match(
      setup,
      /create table if not exists public\.gallery_images[\s\S]*?status text not null default 'pending' check \(status in \('pending', 'approved'\)\)[\s\S]*?featured boolean not null default false/i,
    );

    // Old permissive Public read gallery_images policy is removed
    assert.doesNotMatch(
      setup,
      /create\s+policy\s+"Public read gallery_images"\s+on\s+public\.gallery_images/i,
    );

    // Synced 0018 status column appears before the featured index
    const synced0018Idx = setup.indexOf('Synced migration: 0018_gallery_featured.sql');
    assert.ok(synced0018Idx >= 0, 'Expected synced 0018 block in setup_all.sql');
    const syncedTail = setup.slice(synced0018Idx);
    const statusPos = syncedTail.search(/add\s+column\s+if\s+not\s+exists\s+status\s+text\s+not\s+null\s+default\s+'pending'/i);
    const idxPos = syncedTail.search(/create\s+index\s+if\s+not\s+exists\s+idx_gallery_images_featured_approved/i);
    assert.ok(statusPos >= 0 && idxPos > statusPos, 'status column must precede featured index in setup_all.sql');

    // Strict SELECT and INSERT policies present, UPDATE and DELETE preserved
    assert.match(setup, /create\s+policy\s+"Read approved gallery_images"\s+on\s+public\.gallery_images/i);
    assert.match(setup, /create\s+policy\s+"Staff read pending gallery_images"\s+on\s+public\.gallery_images/i);
    assert.match(
      setup,
      /create\s+policy\s+"Staff insert gallery_images"\s+on\s+public\.gallery_images\s+for\s+insert\s+to\s+authenticated\s+with\s+check\s*\(\s*public\.is_staff_with\(array\['super_admin'\]\)\s+or\s*\(\s*public\.is_staff_with\(array\['tech_volunteer'\]\)\s+and\s+status\s*=\s*'pending'\s+and\s+created_by\s*=\s*auth\.uid\(\)\s*\)\s*\)/i,
    );
    assert.match(setup, /create\s+policy\s+"Super admin update gallery_images"\s+on\s+public\.gallery_images/i);
    assert.match(setup, /create\s+policy\s+"Super admin delete gallery_images"\s+on\s+public\.gallery_images/i);
  });

  it('Apps Script enforces verified Supabase token roles for upload, approve, and delete', () => {
    const harness = createAppsScriptHarness({
      usersByToken: {
        'tok-super': { id: 'uid-super', role: 'super_admin', disabled: false },
        'tok-tech': { id: 'uid-tech', role: 'tech_volunteer', disabled: false },
        'tok-org': { id: 'uid-org', role: 'organiser', disabled: false },
        'tok-vol': { id: 'uid-vol', role: 'volunteer', disabled: false },
        'tok-dev': { id: 'uid-dev', role: 'developer', disabled: false },
        'tok-disabled': { id: 'uid-dis', role: 'super_admin', disabled: true },
      },
    });

    // developer role is retired per migration 0011 and must be rejected
    assert.deepEqual(
      harness.post({ action: 'upload_gallery', token: 'tok-dev', role: 'super_admin', base64: TINY_JPEG_BASE64 }),
      { ok: false, error: 'Unauthorized' },
    );
    assert.deepEqual(
      harness.post({ action: 'upload_gallery', token: 'tok-disabled', base64: TINY_JPEG_BASE64 }),
      { ok: false, error: 'Unauthorized' },
    );

    // organiser and volunteer cannot upload (even if spoofing role in body)
    assert.deepEqual(
      harness.post({ action: 'upload_gallery', token: 'tok-org', role: 'super_admin', base64: TINY_JPEG_BASE64 }),
      { ok: false, error: 'Forbidden' },
    );
    assert.deepEqual(
      harness.post({ action: 'upload_gallery', token: 'tok-vol', role: 'super_admin', base64: TINY_JPEG_BASE64 }),
      { ok: false, error: 'Forbidden' },
    );

    // tech_volunteer upload is always pending and cannot set featured, even if payload claims otherwise
    const techRes = harness.post({
      action: 'upload_gallery',
      token: 'tok-tech',
      role: 'super_admin',
      approved: true,
      featured: true,
      day: 2,
      caption: 'Tech Upload',
      base64: TINY_JPEG_BASE64,
    });
    assert.equal(techRes.ok, true);
    assert.equal(techRes.approved, false);
    assert.equal(techRes.featured, false);

    const techFile = harness.files.find((f) => f._state.id === techRes.fileId);
    const techMeta = JSON.parse(techFile._state.description);
    assert.equal(techMeta.approved, false);
    assert.equal(techMeta.featured, false);
    assert.equal(techMeta.uploadedBy, 'uid-tech');

    // Public feed hides pending tech_volunteer upload
    const publicBefore = harness.get({ category: 'gallery' });
    assert.equal(publicBefore.ok, true);
    assert.equal(publicBefore.images.length, 0);

    // super_admin upload is approved and may set featured
    const superRes = harness.post({
      action: 'upload_gallery',
      token: 'tok-super',
      featured: true,
      day: 1,
      caption: 'Admin Featured',
      base64: TINY_JPEG_BASE64,
    });
    assert.equal(superRes.ok, true);
    assert.equal(superRes.approved, true);
    assert.equal(superRes.featured, true);

    const publicAfterSuper = harness.get({ category: 'gallery' });
    assert.equal(publicAfterSuper.images.length, 1);
    assert.equal(publicAfterSuper.images[0].fileId, superRes.fileId);

    // Only super_admin may approve or delete
    for (const nonAdminToken of ['tok-tech', 'tok-org', 'tok-vol']) {
      assert.deepEqual(
        harness.post({ action: 'approve', token: nonAdminToken, role: 'super_admin', fileId: techRes.fileId }),
        { ok: false, error: 'Forbidden' },
      );
      assert.deepEqual(
        harness.post({ action: 'delete', token: nonAdminToken, role: 'super_admin', fileId: techRes.fileId }),
        { ok: false, error: 'Forbidden' },
      );
    }
    assert.deepEqual(
      harness.post({ action: 'approve', token: 'tok-dev', fileId: techRes.fileId }),
      { ok: false, error: 'Unauthorized' },
    );

    // super_admin can approve the tech_volunteer photo, making it public
    const approveRes = harness.post({ action: 'approve', token: 'tok-super', fileId: techRes.fileId });
    assert.deepEqual(approveRes, { ok: true, fileId: techRes.fileId, approved: true });
    assert.equal(harness.get({ category: 'gallery' }).images.length, 2);

    // Admin list reports pending/approved accurately
    const adminList = harness.post({ action: 'list_admin', token: 'tok-super', category: 'gallery' });
    assert.equal(adminList.ok, true);
    assert.equal(adminList.images.every((i) => i.approved === true), true);

    // super_admin can delete the photo
    const delRes = harness.post({ action: 'delete', token: 'tok-super', fileId: techRes.fileId });
    assert.deepEqual(delRes, { ok: true, fileId: techRes.fileId, deleted: true });
    assert.equal(harness.get({ category: 'gallery' }).images.length, 1);
  });

  it('app preserves Drive pending status and defaults missing gallery status to pending', () => {
    const api = fs.readFileSync('src/services/api.ts', 'utf8');
    const admin = fs.readFileSync('src/pages/AdminPage.tsx', 'utf8');

    // DriveImageItem includes approved and featured
    assert.match(api, /export interface DriveImageItem\s*\{[\s\S]*?approved\?:\s*boolean;[\s\S]*?featured\?:\s*boolean;/);
    // listAdminDrive preserves approved and featured flags from Apps Script
    assert.match(api, /export async function listAdminDrive[\s\S]*?approved:\s*im\.approved === true,[\s\S]*?featured:\s*Boolean\(im\.featured\)/);
    // mapGalleryRow fails closed to pending when status is absent
    assert.match(
      api,
      /function mapGalleryRow[\s\S]*?String\(row\.status \|\| 'pending'\)\.toLowerCase\(\);[\s\S]*?rawStatus === 'approved' \? 'approved' : 'pending'/,
    );

    // Admin Drive moderation queue shows Pending/Approved badge and has no duplicate approve/delete buttons
    assert.match(
      admin,
      /item\.approved \? 'pill pill-primary' : 'pill pill-saffron-solid'[\s\S]*?item\.approved \? 'Approved' : 'Pending'/,
    );
    assert.doesNotMatch(admin, /approveDriveItem|deleteDriveItem/);

    // Public gallery serves from Supabase only (no public Drive fetching) and paginates at 24
    const galleryPage = fs.readFileSync('src/pages/GalleryPage.tsx', 'utf8');
    const spirit = fs.readFileSync('src/components/FestivalSpiritCarousel.tsx', 'utf8');
    assert.doesNotMatch(galleryPage, /fetchDriveImages|getCachedDriveImages|loadDrive/);
    assert.doesNotMatch(spirit, /fetchDriveImages|getCachedDriveImages|loadDrive/);
    assert.match(galleryPage, /GALLERY_PAGE_SIZE\s*=\s*24/);
    assert.match(galleryPage, /Load more/);

    // LNF_SHARED_SECRET is enforced in Apps Script + Edge Function and never exposed in src/
    const gs = fs.readFileSync('scripts/google_drive_gallery_script.gs', 'utf8');
    const lnfFn = fs.readFileSync('supabase/functions/submit-lost-found/index.ts', 'utf8');
    assert.match(gs, /LNF_SHARED_SECRET/);
    assert.match(lnfFn, /LNF_SHARED_SECRET/);
    assert.doesNotMatch(api, /LNF_SHARED_SECRET/);
    assert.doesNotMatch(admin, /LNF_SHARED_SECRET/);

    // Tech volunteer uploads via Drive remain pending
    assert.match(admin, /const uploadStatus: 'pending' \| 'approved' = canEditGallery \? 'approved' : 'pending';/);
  });

  it('rejects Apps Script staff requests unless is_staff_with strictly returns true', () => {
    const harness = createAppsScriptHarness({
      usersByToken: {
        'tok-false': { id: 'u1', role: 'super_admin', disabled: false, isStaffWith: false },
        'tok-str': { id: 'u2', role: 'super_admin', disabled: false, isStaffWith: 'true' },
        'tok-null': { id: 'u3', role: 'organiser', disabled: false, isStaffWith: null },
        'tok-ok': { id: 'u4', role: 'super_admin', disabled: false, isStaffWith: true },
      },
    });
    assert.deepEqual(harness.post({ action: 'list_admin', token: 'tok-false' }), { ok: false, error: 'Unauthorized' });
    assert.deepEqual(harness.post({ action: 'list_admin', token: 'tok-str' }), { ok: false, error: 'Unauthorized' });
    assert.deepEqual(harness.post({ action: 'list_admin', token: 'tok-null' }), { ok: false, error: 'Unauthorized' });
    assert.equal(harness.post({ action: 'list_admin', token: 'tok-ok' }).ok, true);
  });
});
