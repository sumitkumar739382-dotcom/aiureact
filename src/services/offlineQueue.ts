/**
 * Unified IndexedDB offline submission & sync queue for ALL public forms
 * (Turnstile-verified on sync) and authenticated Admin Portal data forms.
 *
 * Security invariants:
 * - NEVER stores Cloudflare Turnstile tokens in IndexedDB.
 * - Uses a unique UUID v4 `clientRequestId` per submission for DB-level idempotency.
 * - Never marks an offline item as confirmed/synced until server-side verification succeeds.
 * - Never silently deletes pending or failed records.
 * - Coordinates multi-tab sync with navigator.locks where supported.
 */

export type OfflineQueueStatus =
  | 'pending_sync'
  | 'awaiting_verification'
  | 'synced'
  | 'failed'
  | 'duplicate';

export type OfflineQueueKind =
  | 'help_query'
  | 'bug_report'
  | 'lost_found'
  | 'notice_create'
  | 'notice_update'
  | 'daily_bite_save'
  | 'event_save'
  | 'venue_status'
  | 'contact_save'
  | 'performance_create'
  | 'performance_update'
  | 'performance_status';

export type OfflineQueueScope = 'public' | 'admin';

export interface OfflineQueueItem {
  id: string;
  clientRequestId: string;
  scope: OfflineQueueScope;
  kind: OfflineQueueKind;
  label: string;
  payload: Record<string, unknown>;
  /** Optional compressed photo Blob for Lost & Found submissions. */
  fileBlob?: Blob;
  fileName?: string;
  fileType?: string;
  status: OfflineQueueStatus;
  serverId?: string;
  error?: string;
  attempts: number;
  createdAt: number;
  updatedAt: number;
}

const DB_NAME = 'kym_2027_offline_queue';
const DB_VERSION = 1;
const STORE_NAME = 'submissions';
const LOCK_NAME = 'kym_2027_offline_sync_lock';

const listeners = new Set<() => void>();
const memoryFallback = new Map<string, OfflineQueueItem>();
let activeSyncFlag = false;

export const OFFLINE_SAVED_NOTICE =
  'Your submission has been saved on this device and will be submitted when an internet connection becomes available. This is not a confirmed submission.';

export function generateClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function isLikelyOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!err) return false;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err instanceof TypeError) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('timed out') ||
    msg.includes('load failed')
  );
}

export function isPublicKind(kind: OfflineQueueKind): boolean {
  return kind === 'help_query' || kind === 'bug_report' || kind === 'lost_found';
}

function notifyListeners(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

export function subscribeOfflineQueue(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function openQueueDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('scope', 'scope', { unique: false });
          store.createIndex('status', 'status', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function stripSensitiveFields(payload: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    const lk = k.toLowerCase();
    // Never store Turnstile tokens or password fields in IndexedDB
    if (lk.includes('turnstile') || lk.includes('password') || lk === 'accesstoken') continue;
    clean[k] = v;
  }
  return clean;
}

export async function enqueueOfflineItem(input: {
  kind: OfflineQueueKind;
  label: string;
  payload: Record<string, unknown>;
  file?: File | null;
  clientRequestId?: string;
}): Promise<OfflineQueueItem> {
  const now = Date.now();
  const scope: OfflineQueueScope = isPublicKind(input.kind) ? 'public' : 'admin';
  const clientRequestId = input.clientRequestId || generateClientRequestId();
  const item: OfflineQueueItem = {
    id: clientRequestId,
    clientRequestId,
    scope,
    kind: input.kind,
    label: input.label.trim().slice(0, 140),
    payload: stripSensitiveFields(input.payload),
    ...(input.file
      ? {
          fileBlob: input.file.slice(0, input.file.size, input.file.type),
          fileName: input.file.name || 'photo.jpg',
          fileType: input.file.type || 'image/jpeg',
        }
      : {}),
    status:
      typeof navigator !== 'undefined' && navigator.onLine !== false && scope === 'public'
        ? 'awaiting_verification'
        : 'pending_sync',
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  };

  const db = await openQueueDb();
  if (!db) {
    memoryFallback.set(item.id, item);
    notifyListeners();
    return item;
  }

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save item offline.'));
  });
  db.close();
  notifyListeners();
  return item;
}

export async function listOfflineItems(scope?: OfflineQueueScope): Promise<OfflineQueueItem[]> {
  const db = await openQueueDb();
  let items: OfflineQueueItem[];
  if (!db) {
    items = Array.from(memoryFallback.values());
  } else {
    items = await new Promise<OfflineQueueItem[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineQueueItem[]) || []);
      req.onerror = () => resolve([]);
    });
    db.close();
  }
  const filtered = scope ? items.filter((it) => it.scope === scope) : items;
  return filtered.sort((a, b) => a.createdAt - b.createdAt);
}

export async function updateOfflineItem(
  id: string,
  patch: Partial<Pick<OfflineQueueItem, 'status' | 'serverId' | 'error' | 'attempts'>>,
): Promise<OfflineQueueItem | null> {
  const db = await openQueueDb();
  if (!db) {
    const cur = memoryFallback.get(id);
    if (!cur) return null;
    const updated: OfflineQueueItem = { ...cur, ...patch, updatedAt: Date.now() };
    memoryFallback.set(id, updated);
    notifyListeners();
    return updated;
  }

  const updated = await new Promise<OfflineQueueItem | null>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const cur = getReq.result as OfflineQueueItem | undefined;
      if (!cur) {
        resolve(null);
        return;
      }
      const next: OfflineQueueItem = { ...cur, ...patch, updatedAt: Date.now() };
      const putReq = store.put(next);
      putReq.onsuccess = () => resolve(next);
      putReq.onerror = () => resolve(null);
    };
    getReq.onerror = () => resolve(null);
  });
  db.close();
  notifyListeners();
  return updated;
}

export async function clearSyncedOfflineItems(scope?: OfflineQueueScope): Promise<void> {
  const items = await listOfflineItems(scope);
  const toDelete = items
    .filter((it) => it.status === 'synced' || it.status === 'duplicate')
    .map((it) => it.id);
  if (toDelete.length === 0) return;

  const db = await openQueueDb();
  if (!db) {
    for (const id of toDelete) memoryFallback.delete(id);
    notifyListeners();
    return;
  }

  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const id of toDelete) store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
  db.close();
  notifyListeners();
}

export async function removeOfflineItem(id: string): Promise<void> {
  const db = await openQueueDb();
  if (!db) {
    memoryFallback.delete(id);
    notifyListeners();
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
  db.close();
  notifyListeners();
}

/**
 * Transitions pending public items to `awaiting_verification` when connectivity
 * returns (since Turnstile tokens cannot be stored offline).
 */
export async function markPublicItemsAwaitingVerification(): Promise<number> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;
  const items = await listOfflineItems('public');
  let changed = 0;
  for (const item of items) {
    if (item.status === 'pending_sync') {
      await updateOfflineItem(item.id, { status: 'awaiting_verification', error: undefined });
      changed += 1;
    }
  }
  return changed;
}

/**
 * Runs an async sync callback under a cross-tab Web Lock so two open tabs
 * never submit the same queued record simultaneously.
 */
export async function runWithSyncLock<T>(fn: () => Promise<T>): Promise<T | null> {
  if (activeSyncFlag) return null;
  if (typeof navigator !== 'undefined' && 'locks' in navigator && navigator.locks?.request) {
    return navigator.locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
      if (!lock) return null;
      activeSyncFlag = true;
      try {
        return await fn();
      } finally {
        activeSyncFlag = false;
      }
    });
  }
  activeSyncFlag = true;
  try {
    return await fn();
  } finally {
    activeSyncFlag = false;
  }
}
