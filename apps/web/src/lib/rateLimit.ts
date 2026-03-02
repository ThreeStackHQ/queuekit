/**
 * In-memory sliding window rate limiter.
 * Keyed by apiKey hash. Allows `limit` requests per `windowMs`.
 */

interface WindowEntry {
  timestamps: number[];
}

const windows = new Map<string, WindowEntry>();

export function checkRateLimit(
  key: string,
  limit: number = 60,
  windowMs: number = 60_000
): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const entry = windows.get(key) ?? { timestamps: [] };

  // Purge timestamps outside the window
  entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs);

  if (entry.timestamps.length >= limit) {
    windows.set(key, entry);
    return { allowed: false, remaining: 0 };
  }

  entry.timestamps.push(now);
  windows.set(key, entry);
  return { allowed: true, remaining: limit - entry.timestamps.length };
}
