import "server-only";
import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities, exerciseLogs, type Activity, type ExerciseLog } from "@/db/schema";
import type { ActivityInput, CardioSession } from "@/lib/activity-form";
import { addDays } from "@/lib/dates";
import type { Session } from "@/lib/plan/sessions";
import { getPlanDay, isEditableDay, updateDay } from "@/lib/plan/week";
import { cycleAnchor, cycleOn, type Cycle } from "@/lib/training/cycle";
import type { ExerciseId } from "@/lib/training/exercises";
import { mainSetsOnly, type LoggedSet } from "@/lib/training/progression";

/** How far back the coach looks: long enough for a trend, short enough to still describe the owner today. */
const HISTORY_DAYS = 120;

/** Set logs from `fromDay` (inclusive) onwards without warm-up sets, newest day first. */
export async function listLogsSince(fromDay: string): Promise<ExerciseLog[]> {
  return mainSetsOnly(await db().select().from(exerciseLogs).where(gte(exerciseLogs.day, fromDay)).orderBy(desc(exerciseLogs.day)));
}

/** Earlier logs of the given exercises, warm-up sets included, newest day first. */
export async function listLogsBefore(day: string, exercises: readonly ExerciseId[]): Promise<ExerciseLog[]> {
  if (exercises.length === 0) return [];
  return db()
    .select()
    .from(exerciseLogs)
    .where(
      and(
        inArray(exerciseLogs.exercise, [...exercises]),
        lt(exerciseLogs.day, day),
        gte(exerciseLogs.day, addDays(day, -HISTORY_DAYS)),
      ),
    )
    .orderBy(desc(exerciseLogs.day));
}

export async function listLogsOn(day: string): Promise<ExerciseLog[]> {
  return db().select().from(exerciseLogs).where(eq(exerciseLogs.day, day));
}

/** Saves an exercise's sets for the day, or removes the log when no set is left. */
export async function saveLog(log: {
  day: string;
  session: Session;
  exercise: ExerciseId;
  sets: LoggedSet[];
  rir: number | null;
}): Promise<void> {
  const { day, exercise, ...values } = log;
  if (log.sets.length === 0) {
    await db().delete(exerciseLogs).where(and(eq(exerciseLogs.day, day), eq(exerciseLogs.exercise, exercise)));
    return;
  }
  await db()
    .insert(exerciseLogs)
    .values(log)
    .onConflictDoUpdate({
      target: [exerciseLogs.day, exerciseLogs.exercise],
      set: { ...values, updatedAt: sql`now()` },
    });
}

/** Matches and runs of the last months up to `day`, newest first. */
export async function listActivities(day: string, days = HISTORY_DAYS): Promise<Activity[]> {
  return db()
    .select()
    .from(activities)
    .where(and(gte(activities.day, addDays(day, -days)), lt(activities.day, addDays(day, 1))))
    .orderBy(desc(activities.day), desc(activities.startTime));
}

/** The training cycle `day` falls in. */
export async function getCycle(day: string, today: string): Promise<Cycle> {
  const [lifted, moved] = await Promise.all([
    db().selectDistinct({ day: exerciseLogs.day }).from(exerciseLogs),
    db().selectDistinct({ day: activities.day }).from(activities),
  ]);
  const trained = [...new Set([...lifted, ...moved].map((row) => row.day))].sort();
  return cycleOn(day, cycleAnchor(trained, today));
}

export async function getActivity(day: string, session: CardioSession): Promise<Activity | undefined> {
  const rows = await db()
    .select()
    .from(activities)
    .where(and(eq(activities.day, day), eq(activities.session, session)));
  return rows[0];
}

export async function saveActivity(input: ActivityInput): Promise<void> {
  await db()
    .insert(activities)
    .values(input)
    .onConflictDoUpdate({
      target: [activities.day, activities.session],
      set: { ...input, updatedAt: sql`now()` },
    });
}

/**
 * Marks the plan with a session that has just been recorded, so the owner does
 * not also have to tick it off. A session the plan did not expect replaces
 * what was planned, except a strength session: that one is still to be done.
 */
export async function markTrained(day: string, session: Session, today: string): Promise<void> {
  if (day > today || !isEditableDay(day, today)) return;
  const row = await getPlanDay(day, today);
  if (!row) return;

  if (row.session === session && !row.busy) {
    if (!row.done) await updateDay(day, { done: true }, today);
    return;
  }
  const strengthStillDue = (row.session === "strength_a" || row.session === "strength_b") && !row.busy;
  if (row.done || strengthStillDue) return;
  if (session === "football") {
    await updateDay(day, { busy: false, football: true, manual: false, session, done: true }, today);
  } else if (!row.football) {
    await updateDay(day, { busy: false, manual: true, session, done: true }, today);
  }
}
