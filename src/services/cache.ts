interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const STORAGE_PREFIX = 'hk_bioatlas_api_cache_v1:';
const DEFAULT_TTL_MS = 30 * 60 * 1000; // 30 minutes

export function getCached<T>(key: string): T | null {
  const now = Date.now();
  const inMem = memoryCache.get(key);
  if (inMem) {
    if (inMem.expiresAt > now) {
      return inMem.value as T;
    }
    memoryCache.delete(key);
  }

  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (parsed.expiresAt > now) {
      memoryCache.set(key, parsed);
      return parsed.value;
    }
    sessionStorage.removeItem(STORAGE_PREFIX + key);
  } catch {
    // Ignore storage quota or SSR/test environment restrictions
  }
  return null;
}

export function setCached<T>(
  key: string,
  value: T,
  ttlMs: number = DEFAULT_TTL_MS
): void {
  const entry: CacheEntry<T> = {
    value,
    expiresAt: Date.now() + ttlMs,
  };
  memoryCache.set(key, entry);
  try {
    sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Ignore sessionStorage quota issues
  }
}

export function clearApiCache(): void {
  memoryCache.clear();
}

/**
 * Simple polite pacing queue per host to respect public API rate limits
 * (e.g., iNaturalist recommends <= 60 requests per minute).
 */
const hostQueues = new Map<string, Promise<unknown>>();
const hostLastRun = new Map<string, number>();

export function enqueuePoliteRequest<T>(
  hostKey: string,
  minIntervalMs: number,
  fn: () => Promise<T>
): Promise<T> {
  const prev = hostQueues.get(hostKey) ?? Promise.resolve();
  const next = prev
    .catch(() => undefined)
    .then(async () => {
      const last = hostLastRun.get(hostKey) ?? 0;
      const waitMs = Math.max(0, minIntervalMs - (Date.now() - last));
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
      hostLastRun.set(hostKey, Date.now());
      return fn();
    });

  hostQueues.set(hostKey, next);
  return next;
}
