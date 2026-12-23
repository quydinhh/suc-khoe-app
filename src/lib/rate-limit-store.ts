import "server-only";
import { eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";
import { judge, type RateLimitResult } from "./rate-limit";

/**
 * Counts one attempt for `key` in a fixed window and reports whether it is
 * allowed. One upsert, so two instances counting at the same moment cannot
 * both see the last free slot. Times come from the database clock.
 */
export async function hitRateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const windowEnd = sql`now() + ${windowMs} * interval '1 millisecond'`;
  const expired = sql`${rateLimits.resetAt} <= now()`;
  const [row] = await db()
    .insert(rateLimits)
    .values({ key, count: 1, resetAt: windowEnd })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${expired} then ${windowEnd} else ${rateLimits.resetAt} end`,
      },
    })
    .returning({
      count: rateLimits.count,
      resetAtMs: sql<string>`extract(epoch from ${rateLimits.resetAt}) * 1000`,
      nowMs: sql<string>`extract(epoch from now()) * 1000`,
    });
  return judge(row.count, Number(row.resetAtMs), Number(row.nowMs), limit);
}

/** Forgets a key after a success, and sweeps windows that have ended. */
export async function resetRateLimit(key: string): Promise<void> {
  await db().delete(rateLimits).where(eq(rateLimits.key, key));
  await db().delete(rateLimits).where(lte(rateLimits.resetAt, sql`now()`));
}
