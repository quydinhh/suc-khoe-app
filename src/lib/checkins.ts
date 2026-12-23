import "server-only";
import { asc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { dailyCheckins, type DailyCheckin } from "@/db/schema";
import type { CheckinInput } from "@/lib/checkin-form";

export async function getCheckin(day: string): Promise<DailyCheckin | undefined> {
  const rows = await db().select().from(dailyCheckins).where(eq(dailyCheckins.day, day)).limit(1);
  return rows[0];
}

/** Check-ins from `fromDay` (inclusive) onwards, oldest first. */
export async function listCheckinsSince(fromDay: string): Promise<DailyCheckin[]> {
  return db()
    .select()
    .from(dailyCheckins)
    .where(gte(dailyCheckins.day, fromDay))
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
    });
}

/** Sets only how the owner feels, leaving the watch's numbers of the day alone. */
export async function saveRatings(day: string, ratings: Partial<Pick<DailyCheckin, "energy" | "soreness">>): Promise<void> {
  await db()
    .insert(dailyCheckins)
    .values({ day, ...ratings })
    .onConflictDoUpdate({ target: dailyCheckins.day, set: { ...ratings, updatedAt: sql`now()` } });
}

/** Whether the morning's watch numbers are in, as opposed to only a rating. */
export function hasWatchNumbers(checkin: DailyCheckin | undefined): boolean {
  if (!checkin) return false;
  return [checkin.readiness, checkin.sleepMinutes, checkin.sleepScore, checkin.restingHr, checkin.hrvMs].some((value) => value !== null);
}
