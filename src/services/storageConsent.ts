export interface StorageConsent {
  version: 1;
  status: 'accepted' | 'essential' | 'custom';
  essential: true;
  offlineCache: boolean;
  preferences: boolean;
  updatedAt: string;
}

export interface CacheStats {
  entries: number;
  approxBytes: number;
  hasSw: boolean;
  snapshotUpdatedAt: number | null;
}

export const CONSENT_STORAGE_KEY = 'kym_2027_storage_consent_v1';
export const DATA_SNAPSHOT_KEY = 'kym_2027_data_snapshot_v1';
export const DRIVE_CACHE_PREFIX_KEY = 'kym_2027_drive_cache_';
export const PREFS_STORAGE_KEY = 'kym_2027_prefs';

const SNAPSHOT_FRESH_MS = 30 * 60 * 1000; // 30 minutes fresh TTL
const SNAPSHOT_MAX_STALE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days offline fallback

interface SnapshotEnvelope<T> {
  savedAt: number;
  data: T;
}

export function readStoredConsent(): StorageConsent | null {
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StorageConsent>;
    if (
      parsed.version !== 1 ||
      (parsed.status !== 'accepted' && parsed.status !== 'essential' && parsed.status !== 'custom')
    ) {
      return null;
    }
    return {
      version: 1,
      status: parsed.status,
      essential: true,
      offlineCache: Boolean(parsed.offlineCache),
      preferences: Boolean(parsed.preferences),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function writeStoredConsent(consent: StorageConsent): void {
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(consent));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function isOfflineCacheAllowed(): boolean {
  return readStoredConsent()?.offlineCache === true;
}

export function isPreferencesStorageAllowed(): boolean {
  return readStoredConsent()?.preferences === true;
}

export function readDataSnapshot<T>(): {
  data: T;
  savedAt: number;
  isFresh: boolean;
} | null {
  if (!isOfflineCacheAllowed()) return null;
  try {
    const raw = localStorage.getItem(DATA_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SnapshotEnvelope<T>;
    if (!parsed || typeof parsed.savedAt !== 'number' || !parsed.data) return null;
    const age = Date.now() - parsed.savedAt;
    if (age < 0 || age > SNAPSHOT_MAX_STALE_MS) {
      localStorage.removeItem(DATA_SNAPSHOT_KEY);
      return null;
    }
    return {
      data: parsed.data,
      savedAt: parsed.savedAt,
      isFresh: age <= SNAPSHOT_FRESH_MS,
    };
  } catch {
    return null;
  }
}

export function writeDataSnapshot<T>(data: T): number | null {
  if (!isOfflineCacheAllowed()) return null;
  const savedAt = Date.now();
  try {
    const payload: SnapshotEnvelope<T> = { savedAt, data };
    localStorage.setItem(DATA_SNAPSHOT_KEY, JSON.stringify(payload));
    return savedAt;
  } catch {
    return null;
  }
}

export function clearDataSnapshot(): void {
  try {
    localStorage.removeItem(DATA_SNAPSHOT_KEY);
  } catch {
    // ignore
  }
}

export function clearDriveLocalCaches(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(DRIVE_CACHE_PREFIX_KEY)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function clearPrefsStorage(): void {
  try {
    localStorage.removeItem(PREFS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function notifyServiceWorkerCacheMode(enabled: boolean): void {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const msg = { type: 'SET_CACHE_ENABLED', enabled };
    const sent = new Set<ServiceWorker>();
    const post = (worker: ServiceWorker | null | undefined) => {
      if (!worker || sent.has(worker)) return;
      sent.add(worker);
      worker.postMessage(msg);
    };
    post(navigator.serviceWorker.controller);
    void navigator.serviceWorker
      .getRegistration?.()
      .then((reg) => {
        if (!reg) return;
        post(reg.active);
        post(reg.waiting);
        post(reg.installing);
      })
      .catch(() => {
        // ignore
      });
  } catch {
    // ignore
  }
}

export async function clearAllOptionalCaches(options?: {
  clearPreferences?: boolean;
}): Promise<void> {
  clearDataSnapshot();
  clearDriveLocalCaches();
  if (options?.clearPreferences) {
    clearPrefsStorage();
  }

  try {
    const ctrl = navigator.serviceWorker?.controller;
    if (ctrl) {
      ctrl.postMessage({ type: 'CLEAR_ALL_CACHES' });
    }
  } catch {
    // ignore
  }

  if (typeof caches !== 'undefined') {
    try {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    } catch {
      // ignore
    }
  }
}

export async function getCacheStats(): Promise<CacheStats> {
  let entries = 0;
  let approxBytes = 0;
  let snapshotUpdatedAt: number | null = null;

  try {
    const rawSnap = localStorage.getItem(DATA_SNAPSHOT_KEY);
    if (rawSnap) {
      approxBytes += rawSnap.length * 2;
      entries += 1;
      const parsed = JSON.parse(rawSnap) as { savedAt?: number };
      if (typeof parsed.savedAt === 'number') snapshotUpdatedAt = parsed.savedAt;
    }
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(DRIVE_CACHE_PREFIX_KEY)) {
        const val = localStorage.getItem(k);
        if (val) {
          approxBytes += val.length * 2;
          entries += 1;
        }
      }
    }
  } catch {
    // ignore
  }

  if (typeof caches !== 'undefined') {
    try {
      const names = await caches.keys();
      for (const name of names) {
        const cache = await caches.open(name);
        const keys = await cache.keys();
        entries += keys.length;
        for (const req of keys) {
          try {
            const res = await cache.match(req);
            const lenHeader = res?.headers.get('content-length');
            if (lenHeader) {
              const num = Number(lenHeader);
              if (Number.isFinite(num) && num > 0) approxBytes += num;
            }
          } catch {
            // ignore individual entry failure
          }
        }
      }
    } catch {
      // ignore
    }
  }

  const hasSw =
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    Boolean(navigator.serviceWorker.controller);

  return { entries, approxBytes, hasSw, snapshotUpdatedAt };
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
