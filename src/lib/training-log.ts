import "server-only";
import { and, desc, eq, gte, inArray, lt, lte, max, ne, sql } from "drizzle-orm";
import { db, type Transaction } from "@/db";
import { differs } from "@/db/changes";
import { activities, exerciseLogs, type Activity, type ExerciseLog, type PlanDay } from "@/db/schema";
import { isCardioSession, type ActivityInput, type CardioSession } from "@/lib/activity-form";
import { noteRemoval } from "@/lib/analysis/freshness";
import { CYCLE_ANCHOR_KEY, readState, writeState } from "@/lib/app-state";
import { getIllness, isIll, saveFeeling } from "@/lib/checkins";
import { addDays } from "@/lib/dates";
import { isStrength, type Session } from "@/lib/plan/sessions";
import { changePlan, planDayToChange, replanAround, updateDay, type DayPatch } from "@/lib/plan/week";
import { cycleAnchor, cycleOn, keepAnchor, type Cycle } from "@/lib/training/cycle";
import type { ExerciseId } from "@/lib/training/exercises";
import { mainSetsOnly, type LoggedSet } from "@/lib/training/progression";

/** How far back the coach looks: long enough for a trend, short enough to still describe the owner today. */
export const HISTORY_DAYS = 120;

/** Set logs from `fromDay` up to `toDay` (both inclusive, open-ended without it) without warm-up sets, newest day first. */
export async function listLogsSince(fromDay: string, toDay?: string): Promise<ExerciseLog[]> {
  const days = and(gte(exerciseLogs.day, fromDay), toDay ? lte(exerciseLogs.day, toDay) : undefined);
  return mainSetsOnly(await db().select().from(exerciseLogs).where(days).orderBy(desc(exerciseLogs.day)));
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

type LogInput = { day: string; session: Session; exercise: ExerciseId; sets: LoggedSet[]; rir: number | null };

/** Saves an exercise's sets for the day together with what they mean for the plan. */
export async function saveLog(log: LogInput, today: string): Promise<void> {
  const { day, session } = log;
  await changePlan(async (tx) => {
    await writeLog(tx, log);
    // Warm-up sets alone are not a session yet.
    if (log.sets.some((set) => !set.warmup)) return markTrained(tx, day, session, today);
    const left = mainSetsOnly(await tx.select().from(exerciseLogs).where(eq(exerciseLogs.day, day)));
    if (!left.some((other) => other.session === session)) await unmarkTrained(tx, day, session, today);
  });
}

/** Replaces an exercise's sets, or removes the log when no set is left. */
async function writeLog(tx: Transaction, log: LogInput): Promise<void> {
  const { day, exercise, ...values } = log;
  if (log.sets.length === 0) {
    await tx.delete(exerciseLogs).where(and(eq(exerciseLogs.day, day), eq(exerciseLogs.exercise, exercise)));
    return;
  }
  await tx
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

/** The training cycle `day` falls in. Its start is worked out once and then kept, until a long break starts it over. */
export async function getCycle(day: string, today: string): Promise<Cycle> {
  const stored = await readState(CYCLE_ANCHOR_KEY);
  const anchor = stored === null ? cycleAnchor(await trainedDays(), today) : keepAnchor(stored, await lastTrainedBefore(today), today);
  if (anchor !== stored) await writeState(CYCLE_ANCHOR_KEY, anchor);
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

/** The activity of another kind that began at the same time. Nobody does two at once, so it is the same one saved as something else. */
export async function getTwin({ day, session, startTime }: Pick<ActivityInput, "day" | "session" | "startTime">): Promise<Activity | undefined> {
  if (startTime === null) return undefined;
  const rows = await db()
    .select()
    .from(activities)
    .where(and(eq(activities.day, day), ne(activities.session, session), eq(activities.startTime, startTime)));
  return rows[0];
}

type ActivityKeyColumns = Pick<ActivityInput, "day" | "session">;

const isActivity = ({ day, session }: ActivityKeyColumns) => and(eq(activities.day, day), eq(activities.session, session));

/** Saves one activity and marks the plan with it. `movedFrom` is where it was before its day or kind was corrected. */
export async function saveActivity(input: ActivityInput, movedFrom: ActivityKeyColumns | null, today: string): Promise<void> {
  await changePlan(async (tx) => {
    if (movedFrom) await removeActivity(tx, movedFrom, today);
    await tx
      .insert(activities)
      .values(input)
      .onConflictDoUpdate({
        target: [activities.day, activities.session],
        set: { ...input, updatedAt: sql`now()` },
        setWhere: differs(activities, input),
      });
    await markTrained(tx, input.day, input.session, today);
  });
}

/** Deletes one activity and takes its mark off the plan. */
export async function deleteActivity(activity: ActivityKeyColumns, today: string): Promise<void> {
  await changePlan((tx) => removeActivity(tx, activity, today));
}

async function removeActivity(tx: Transaction, activity: ActivityKeyColumns, today: string): Promise<void> {
  await tx.delete(activities).where(isActivity(activity));
  await unmarkTrained(tx, activity.day, activity.session, today);
  await noteRemoval(tx, activity.day, today);
}

/**
 * Marks the plan with a session that has just been recorded, so the owner does
 * not also have to tick it off. A session the plan did not expect replaces
 * what was planned, except a strength session: that one is still to be done.
 */
async function markTrained(tx: Transaction, day: string, session: Session, today: string): Promise<void> {
  if (day > today) return;
  const row = await planDayToChange(tx, day, today);
  // Whoever trains again is well again.
  if (isIll(await getIllness(addDays(day, -1), tx)) && isIll(await getIllness(day, tx))) await saveFeeling(day, null, tx);
  if (row?.done && !row.busy && row.session === session) return;
  const mark = row && markFor(row, session);
  if (mark) await updateDay(tx, day, mark, today);
  else await replanAround(tx, today);
}

/** How a recorded session changes the plan of its day, or null when it is kept beside it. */
function markFor(row: PlanDay, session: Session): DayPatch | null {
  if (row.session === session && !row.busy) return { done: true };
  const strengthStillDue = isStrength(row.session) && !row.busy && !isStrength(session);
  if (row.done || strengthStillDue) return null;
  // `manual` tells it from a planned match, should the record be deleted.
  if (session === "football") return { busy: false, football: true, manual: true, session, done: true };
  return row.football ? null : { busy: false, manual: true, session, done: true };
}

/**
 * Takes the finished mark back once nothing is recorded of the session any
 * more. A lift stays planned, since a set is often only taken back to correct
 * it. After a match or run the day is the planner's again, and a match nobody
 * had planned goes with its record.
 */
async function unmarkTrained(tx: Transaction, day: string, session: Session, today: string): Promise<void> {
  if (day > today) return;
  const row = await planDayToChange(tx, day, today);
  if (!row?.done || row.busy || row.session !== session) return replanAround(tx, today);
  await updateDay(tx, day, { done: false, ...(isCardioSession(session) ? { manual: false, football: row.football && !row.manual } : {}) }, today);
}
