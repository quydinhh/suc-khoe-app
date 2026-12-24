import "server-only";
import { and, desc, eq, gte, inArray, lt, max, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities, exerciseLogs, type Activity, type ExerciseLog } from "@/db/schema";
import { isCardioSession, type ActivityInput, type CardioSession } from "@/lib/activity-form";
import { readState, writeState } from "@/lib/app-state";
import { addDays } from "@/lib/dates";
import type { Session } from "@/lib/plan/sessions";
import { getPlanDay, isEditableDay, updateDay } from "@/lib/plan/week";
import { cycleAnchor, cycleOn, keepAnchor, type Cycle } from "@/lib/training/cycle";
import type { ExerciseId } from "@/lib/training/exercises";
import { mainSetsOnly, type LoggedSet } from "@/lib/training/progression";

/** How far back the coach looks: long enough for a trend, short enough to still describe the owner today. */
export const HISTORY_DAYS = 120;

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

/** The last day before `day` with any lifting. */
export async function lastLiftBefore(day: string): Promise<string | null> {
  const [row] = await db().select({ day: max(exerciseLogs.day) }).from(exerciseLogs).where(lt(exerciseLogs.day, day));
  return row?.day ?? null;
}

const ANCHOR_KEY = "cycle_anchor";

/** The training cycle `day` falls in. Its start is worked out once and then kept, until a long break starts it over. */
export async function getCycle(day: string, today: string): Promise<Cycle> {
  const stored = await readState(ANCHOR_KEY);
  const anchor = stored === null ? cycleAnchor(await trainedDays(), today) : keepAnchor(stored, await lastTrainedBefore(today), today);
  if (anchor !== stored) await writeState(ANCHOR_KEY, anchor);
  return cycleOn(day, anchor);
}

async function trainedDays(): Promise<string[]> {
  const [lifted, moved] = await Promise.all([
    db().selectDistinct({ day: exerciseLogs.day }).from(exerciseLogs),
    db().selectDistinct({ day: activities.day }).from(activities),
  ]);
  return [...new Set([...lifted, ...moved].map((row) => row.day))].sort();
}

async function lastTrainedBefore(day: string): Promise<string | null> {
  const [lifted, [moved]] = await Promise.all([
    lastLiftBefore(day),
    db().select({ day: max(activities.day) }).from(activities).where(lt(activities.day, day)),
  ]);
  return [lifted, moved?.day ?? null].reduce((latest, next) => (latest === null || (next !== null && next > latest) ? next : latest), null);
}

export async function getActivity(day: string, session: CardioSession): Promise<Activity | undefined> {
  const rows = await db()
    .select()
    .from(activities)
    .where(and(eq(activities.day, day), eq(activities.session, session)));
  return rows[0];
}

type ActivityKeyColumns = Pick<ActivityInput, "day" | "session">;

const isActivity = ({ day, session }: ActivityKeyColumns) => and(eq(activities.day, day), eq(activities.session, session));

/** Saves one activity. `movedFrom` is where it was before its day or kind was corrected. */
export async function saveActivity(input: ActivityInput, movedFrom: ActivityKeyColumns | null = null): Promise<void> {
  await db().transaction(async (tx) => {
    if (movedFrom) await tx.delete(activities).where(isActivity(movedFrom));
    await tx
      .insert(activities)
      .values(input)
      .onConflictDoUpdate({
        target: [activities.day, activities.session],
        set: { ...input, updatedAt: sql`now()` },
      });
  });
}

export async function deleteActivity(activity: ActivityKeyColumns): Promise<void> {
  await db().delete(activities).where(isActivity(activity));
}

/** Whether any main set of a strength session is left on the day. */
export async function hasLifts(day: string, session: Session): Promise<boolean> {
  return mainSetsOnly(await listLogsOn(day)).some((log) => log.session === session);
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
    // `manual` tells it from a planned match, should the record be deleted.
    await updateDay(day, { busy: false, football: true, manual: true, session, done: true }, today);
  } else if (!row.football) {
    await updateDay(day, { busy: false, manual: true, session, done: true }, today);
  }
}

/**
 * Takes the finished mark back once nothing is recorded of the session any
 * more. A lift stays planned, since a set is often only taken back to correct
 * it. After a match or run the day is the planner's again, and a match nobody
 * had planned goes with its record.
 */
export async function unmarkTrained(day: string, session: Session, today: string): Promise<void> {
  if (day > today || !isEditableDay(day, today)) return;
  const row = await getPlanDay(day, today);
  if (!row?.done || row.busy || row.session !== session) return;
  await updateDay(day, { done: false, ...(isCardioSession(session) ? { manual: false, football: row.football && !row.manual } : {}) }, today);
}
