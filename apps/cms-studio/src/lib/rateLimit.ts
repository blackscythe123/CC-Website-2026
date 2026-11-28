export interface RateLimiter {
  /** True when this identifier may proceed; false once it is over the limit for the current window. */
  check(identifier: string, now?: number): boolean;
  /** Number of identifiers currently tracked (for tests). */
  size(): number;
}

/** Fixed-window in-memory limiter. Expired entries are dropped on every call so the map can't grow forever. */
export function createRateLimiter(max: number, windowMs: number): RateLimiter {
  const map = new Map<string, { count: number; resetAt: number }>();
  return {
    check(identifier, now = Date.now()) {
      for (const [key, entry] of map) if (now > entry.resetAt) map.delete(key);
      const entry = map.get(identifier);
      if (!entry) {
        map.set(identifier, { count: 1, resetAt: now + windowMs });
        return true;
      }
      if (entry.count >= max) return false;
      entry.count += 1;
      return true;
    },
    size: () => map.size,
  };
}
