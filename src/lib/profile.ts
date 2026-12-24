import "server-only";
import { cache } from "react";
import { and, asc, desc, eq, gt, gte, isNotNull, lt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { dailyCheckins, profile, weighIns, type Profile } from "@/db/schema";
import { maxHrByAge, median, type Weight } from "@/lib/body";
import { addDays } from "@/lib/dates";
import type { ProfileInput } from "@/lib/profile-form";
import type { Heart } from "@/lib/training/conditioning";

export const getProfile = cache(async (): Promise<Profile | undefined> => (await db().select().from(profile).limit(1))[0]);

export async function getName(): Promise<string | null> {
  return (await getProfile())?.name ?? null;
}

export async function saveProfile(input: ProfileInput): Promise<void> {
  await db()
    .insert(profile)
    .values(input)
    .onConflictDoUpdate({ target: profile.id, set: { ...input, updatedAt: sql`now()` } });
}

/** Weigh-ins from `fromDay` (inclusive) onwards, oldest first. */
export async function listWeights(fromDay: string): Promise<Weight[]> {
  return db().select({ day: weighIns.day, kg: weighIns.kg }).from(weighIns).where(gte(weighIns.day, fromDay)).orderBy(asc(weighIns.day));
}

export async function lastWeightBefore(day: string): Promise<Weight | undefined> {
  const rows = await db().select({ day: weighIns.day, kg: weighIns.kg }).from(weighIns).where(lt(weighIns.day, day)).orderBy(desc(weighIns.day)).limit(1);
  return rows[0];
}

/** Weighing again on the same day replaces the first number. */
export async function saveWeight(day: string, kg: number): Promise<void> {
  await db()
    .insert(weighIns)
    .values({ day, kg })
    .onConflictDoUpdate({ target: weighIns.day, set: { kg, updatedAt: sql`now()` } });
}

export async function deleteWeight(day: string): Promise<void> {
  await db().delete(weighIns).where(eq(weighIns.day, day));
}

/** The middle of a few mornings: one bad night moves a single one by several beats. */
const RESTING_MORNINGS = 7;
const RESTING_DAYS = 28;

/** What the heart rate zones on `day` go by, besides the workouts. */
export async function getHeart(day: string): Promise<Heart> {
  const [own, mornings] = await Promise.all([
    getProfile(),
    db()
      .select({ restingHr: dailyCheckins.restingHr })
      .from(dailyCheckins)
      .where(and(isNotNull(dailyCheckins.restingHr), lte(dailyCheckins.day, day), gt(dailyCheckins.day, addDays(day, -RESTING_DAYS))))
      .orderBy(desc(dailyCheckins.day))
      .limit(RESTING_MORNINGS),
  ]);
  return {
    watchMax: own?.maxHr ?? null,
    ageMax: own?.birthYear ? maxHrByAge(own.birthYear, day) : null,
    resting: median(mornings.flatMap((morning) => morning.restingHr ?? [])),
  };
}
