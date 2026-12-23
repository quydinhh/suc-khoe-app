type Bucket = { count: number; resetAt: number };

/**
 * Fixed-window limiter kept in process memory. Enough for a single-instance,
 * single-user app: it slows password guessing, and scrypt makes each guess
 * expensive. It resets when the server restarts.
 */
export class RateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Records one attempt and reports whether it is allowed. */
  hit(key: string, now: number = Date.now()): { allowed: boolean; retryAfterSec: number } {
    this.prune(now);
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return { allowed: true, retryAfterSec: 0 };
    }
    bucket.count += 1;
    const allowed = bucket.count <= this.limit;
    return { allowed, retryAfterSec: allowed ? 0 : Math.ceil((bucket.resetAt - now) / 1000) };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  private prune(now: number): void {
    if (this.buckets.size < 1000) return;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}
