export type RateLimitResult = { allowed: boolean; retryAfterSec: number };

/**
 * Verdict for an attempt that has just been counted: `count` attempts so far
 * in a window that ends at `resetAtMs`. Pure, so the rule is unit tested
 * without a database.
 */
export function judge(count: number, resetAtMs: number, nowMs: number, limit: number): RateLimitResult {
  if (count <= limit) return { allowed: true, retryAfterSec: 0 };
  return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000)) };
}
