import { createHash, randomBytes, timingSafeEqual } from "crypto";

/**
 * Generate a secure API key with 256-bit entropy.
 * Returns the raw key (shown to user once) and the SHA-256 hash (stored in DB).
 */
export function generateApiKey(): { raw: string; hash: string } {
  const raw = randomBytes(32).toString("hex"); // 256 bits
  const hash = hashApiKey(raw);
  return { raw, hash };
}

/**
 * Hash an API key for safe storage.
 */
export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/**
 * Constant-time comparison of a provided key against a stored hash.
 * Prevents timing attacks on API key authentication.
 */
export function verifyApiKey(provided: string, storedHash: string): boolean {
  const providedHash = hashApiKey(provided);
  const a = Buffer.from(providedHash, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
