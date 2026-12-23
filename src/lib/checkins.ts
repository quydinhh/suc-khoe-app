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
  const values = { ...input, source: "manual" };
  await db()
    .insert(dailyCheckins)
    .values(values)
    .onConflictDoUpdate({
      target: dailyCheckins.day,
      set: { ...values, updatedAt: sql`now()` },
    });
}
