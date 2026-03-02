/**
 * Simple in-memory rate limiter (token bucket per key).
 * For production, replace with Redis-backed implementation.
 */

interface Bucket {
  tokens: number;
  lastRefill: number;
}

const store = new Map<string, Bucket>();

/**
 * Check and consume a token for the given key.
 * @param key    Unique identifier (e.g. IP or API key)
 * @param limit  Max requests per window
 * @param windowMs  Window size in milliseconds
 * @returns true if allowed, false if rate-limited
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const bucket = store.get(key) ?? { tokens: limit, lastRefill: now };

  // Refill tokens proportionally based on elapsed time
  const elapsed = now - bucket.lastRefill;
  const refill = Math.floor((elapsed / windowMs) * limit);
  if (refill > 0) {
    bucket.tokens = Math.min(limit, bucket.tokens + refill);
    bucket.lastRefill = now;
  }

  if (bucket.tokens <= 0) {
    store.set(key, bucket);
    return false;
  }

  bucket.tokens -= 1;
  store.set(key, bucket);
  return true;
}

/** Rate limit presets */
export const LIMITS = {
  ingest: { limit: 60, windowMs: 60_000 },      // 60 req/min per API key
  billing: { limit: 10, windowMs: 60_000 },      // 10 req/min per user
} as const;
