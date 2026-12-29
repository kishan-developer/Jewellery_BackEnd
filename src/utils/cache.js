// Lightweight, zero-dependency in-memory TTL cache with prefix invalidation.
// Keeps hot reads (metal rates, banners, categories, analytics) sub-millisecond.
const store = new Map();
const MAX_ENTRIES = 500;

export function getCache(key) {
  const entry = store.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    store.delete(key);
    return undefined;
  }
  return entry.value;
}

export function setCache(key, value, ttlMs = 30_000) {
  if (store.size >= MAX_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) store.delete(oldestKey);
  }
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

export async function remember(key, ttlMs, loader) {
  const hit = getCache(key);
  if (hit !== undefined) return hit;
  const value = await loader();
  setCache(key, value, ttlMs);
  return value;
}

export function invalidateCache(prefix) {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

export function cacheSize() {
  return store.size;
}
