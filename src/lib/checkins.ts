import "server-only";
import { and, asc, eq, gte, isNotNull, lte, sql } from "drizzle-orm";
import { db, inTransaction, type Executor } from "@/db";
import { differs } from "@/db/changes";
import { dailyCheckins, type DailyCheckin } from "@/db/schema";
import { noteRemoval } from "@/lib/analysis/freshness";
import type { CheckinInput } from "@/lib/checkin-form";
import { addDays } from "@/lib/dates";
import { illnessOn, type Illness } from "@/lib/training/illness";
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
 * An illness goes on in silence, so with nothing else to say its end is noted.
 */
export async function saveFeeling(day: string, said: Feeling | null, executor: Executor = db()): Promise<void> {
  const feeling = said ?? (isIll(await getIllness(addDays(day, -1), executor)) ? "well" : null);
  await executor
    .insert(dailyCheckins)
    .values({ day, feeling })
    .onConflictDoUpdate({ target: dailyCheckins.day, set: { feeling } });
}

/** No illness that still matters began longer ago than this. */
const ILLNESS_DAYS = 120;

export async function getIllness(day: string, executor: Executor = db()): Promise<Illness | null> {
  const said = await executor
    .select({ day: dailyCheckins.day, feeling: dailyCheckins.feeling })
    .from(dailyCheckins)
    .where(and(gte(dailyCheckins.day, addDays(day, -ILLNESS_DAYS)), lte(dailyCheckins.day, day), isNotNull(dailyCheckins.feeling)));
  return illnessOn(day, said);
}

export function isIll(illness: Illness | null): illness is Illness & { back: null } {
  return illness !== null && illness.back === null;
}

/** Whether the morning's watch numbers are in, as opposed to only a feeling. */
export function hasWatchNumbers(checkin: DailyCheckin | undefined): boolean {
  if (!checkin) return false;
  return [checkin.readiness, checkin.sleepMinutes, checkin.sleepScore, checkin.restingHr, checkin.hrvMs].some((value) => value !== null);
}
