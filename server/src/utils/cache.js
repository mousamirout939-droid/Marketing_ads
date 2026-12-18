const memory = new Map();

export function cacheGet(key) {
  const entry = memory.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    memory.delete(key);
    return undefined;
  }
  return entry.value;
}

export function cacheSet(key, value, ttlSeconds = 60) {
  memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  return value;
}

export function cacheDeletePrefix(prefix) {
  for (const key of memory.keys()) {
    if (key.startsWith(prefix)) memory.delete(key);
  }
}
