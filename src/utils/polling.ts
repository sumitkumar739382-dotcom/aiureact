const inFlight = new Map<string, Promise<unknown>>();
const lastSuccessAt = new Map<string, number>();

export function isTabActiveAndOnline(): boolean {
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
    return false;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  return true;
}

export function dedupePoll<T>(
  key: string,
  fetcher: () => Promise<T>,
  opts?: { minIntervalMs?: number; force?: boolean },
): Promise<T | null> {
  const minGap = opts?.minIntervalMs ?? 0;
  const force = Boolean(opts?.force);

  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  if (!force && minGap > 0) {
    const prevAt = lastSuccessAt.get(key) ?? 0;
    if (Date.now() - prevAt < minGap) {
      return Promise.resolve(null);
    }
  }

  const promise = fetcher()
    .then((result) => {
      lastSuccessAt.set(key, Date.now());
      return result;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
}

export function markPollFresh(key: string): void {
  lastSuccessAt.set(key, Date.now());
}

export function serializeForCompare(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}
