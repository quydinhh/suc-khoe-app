import "server-only";
import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { db, inTransaction } from "@/db";
import { differs } from "@/db/changes";
import { dailyCheckins, type DailyCheckin } from "@/db/schema";
import { noteRemoval } from "@/lib/analysis/freshness";
import type { CheckinInput } from "@/lib/checkin-form";
import type { Feeling } from "@/lib/training/readiness";

export async function getCheckin(day: string): Promise<DailyCheckin | undefined> {
  const rows = await db().select().from(dailyCheckins).where(eq(dailyCheckins.day, day)).limit(1);
  return rows[0];
}

/** Check-ins from `fromDay` up to `toDay` (both inclusive, open-ended without it), oldest first. */
export async function listCheckinsSince(fromDay: string, toDay?: string): Promise<DailyCheckin[]> {
  return db()
    .select()
    .from(dailyCheckins)
    .where(and(gte(dailyCheckins.day, fromDay), toDay ? lte(dailyCheckins.day, toDay) : undefined))
    .orderBy(asc(dailyCheckins.day));
}

/** Creates the day's check-in, or replaces its values when one already exists. */
export async function upsertCheckin(input: CheckinInput): Promise<void> {
  await db()
    .insert(dailyCheckins)
    .values(input)
    .onConflictDoUpdate({
      target: dailyCheckins.day,
      set: { ...input, updatedAt: sql`now()` },
      setWhere: differs(dailyCheckins, input),
    });
}

export async function deleteCheckin(day: string, today: string): Promise<void> {
  await inTransaction(async (tx) => {
    await tx.delete(dailyCheckins).where(eq(dailyCheckins.day, day));
    await noteRemoval(tx, day, today);
  });
}

/**
 * Sets only how the owner feels. The watch's numbers of the day stay, and so does
 * `updatedAt`, which tells when those came in. `null` takes the feeling back.
 */
export async function saveFeeling(day: string, feeling: Feeling | null): Promise<void> {
  await db()
    .insert(dailyCheckins)
    .values({ day, feeling })
    .onConflictDoUpdate({ target: dailyCheckins.day, set: { feeling } });
}

/** Whether the morning's watch numbers are in, as opposed to only a feeling. */
export function hasWatchNumbers(checkin: DailyCheckin | undefined): boolean {
  if (!checkin) return false;
  return [checkin.readiness, checkin.sleepMinutes, checkin.sleepScore, checkin.restingHr, checkin.hrvMs].some((value) => value !== null);
}
