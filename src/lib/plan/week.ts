import "server-only";
import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { planDays, planSettings, type PlanDay } from "@/db/schema";
import { addDays, weekdayIndex, weekStart } from "@/lib/dates";
import { DAYS_IN_WEEK, planWeek, trainingFor, weekNotes, type PlanDayInput, type PlanNote } from "./planner";
import type { PlanDefaults } from "./form";
import type { Session } from "./sessions";

/** How many weeks ahead of the current one can be planned and edited. */
export const WEEKS_AHEAD = 3;

export type WeekPlan = { monday: string; days: PlanDay[]; notes: PlanNote[] };

/** A re-planned week: the sessions before and after, Monday first. */
export type Replan = { monday: string; before: Session[]; after: Session[] };

export type DayPatch = Partial<Pick<PlanDay, "football" | "coach" | "busy" | "done" | "manual" | "session">>;

type Database = ReturnType<typeof db>;
type Executor = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

/** The owner's usual week until they change it in settings: matches on Tuesday and Thursday. */
const DEFAULT_SETTINGS: PlanDefaults = {
  defaultFootballDays: [1, 3],
  defaultCoachDays: [],
  coachDayMode: "normal",
};

export async function getPlanSettings(executor: Executor = db()): Promise<PlanDefaults> {
  const [row] = await executor.select().from(planSettings).limit(1);
  if (!row) return DEFAULT_SETTINGS;
  return {
    defaultFootballDays: row.defaultFootballDays,
    defaultCoachDays: row.defaultCoachDays,
    coachDayMode: row.coachDayMode,
  };
}

/** First Monday that can no longer be edited is the one before this. */
export function firstEditableMonday(today: string): string {
  return weekStart(today);
}

export function lastEditableMonday(today: string): string {
  return addDays(weekStart(today), WEEKS_AHEAD * DAYS_IN_WEEK);
}

/** Days of the current week and the next few weeks can change; older ones are history. */
export function isEditableDay(day: string, today: string): boolean {
  return day >= firstEditableMonday(today) && day <= addDays(lastEditableMonday(today), DAYS_IN_WEEK - 1);
}

async function selectWeek(executor: Executor, monday: string): Promise<PlanDay[]> {
  return executor
    .select()
    .from(planDays)
    .where(and(gte(planDays.day, monday), lte(planDays.day, addDays(monday, DAYS_IN_WEEK - 1))))
    .orderBy(asc(planDays.day));
}

async function sessionOn(executor: Executor, day: string): Promise<Session | null> {
  const [row] = await executor.select({ session: planDays.session }).from(planDays).where(eq(planDays.day, day));
  return row?.session ?? null;
}

/**
 * What a past day counts as. It keeps its planned session unless the owner
 * says a match did or did not happen after the fact.
 */
function pastSession(row: PlanDay): Session {
  if (row.football) return "football";
  return row.session === "football" ? "rest" : row.session;
}

function toPlannerDay(row: PlanDay, today: string): PlanDayInput {
  const flags = { football: row.football, coach: row.coach, busy: row.busy };
  if (row.busy) return { ...flags, locked: null };
  if (row.day < today) return { ...flags, locked: pastSession(row) };
  if (row.done || row.manual) return { ...flags, locked: row.session };
  return { ...flags, locked: null };
}

async function createWeek(executor: Executor, monday: string, settings: PlanDefaults): Promise<void> {
  const days: PlanDayInput[] = Array.from({ length: DAYS_IN_WEEK }, (_, index) => ({
    football: settings.defaultFootballDays.includes(index),
    coach: settings.defaultCoachDays.includes(index),
    busy: false,
    locked: null,
  }));
  const { sessions } = planWeek({
    days,
    coachDayMode: settings.coachDayMode,
    before: await sessionOn(executor, addDays(monday, -1)),
  });
  await executor
    .insert(planDays)
    .values(
      days.map((day, index) => ({
        day: addDays(monday, index),
        football: day.football,
        coach: day.coach,
        session: sessions[index],
      })),
    )
    .onConflictDoNothing();
}

/** Re-plans one stored week in place. Returns null when the week has no rows yet. */
async function replanWeek(
  executor: Executor,
  monday: string,
  today: string,
  settings: PlanDefaults,
): Promise<Replan | null> {
  const rows = await selectWeek(executor, monday);
  if (rows.length !== DAYS_IN_WEEK) return null;

  const { sessions } = planWeek({
    days: rows.map((row) => toPlannerDay(row, today)),
    coachDayMode: settings.coachDayMode,
    before: await sessionOn(executor, addDays(monday, -1)),
  });

  for (const [index, row] of rows.entries()) {
    if (row.session === sessions[index]) continue;
    await executor
      .update(planDays)
      .set({ session: sessions[index], updatedAt: sql`now()` })
      .where(eq(planDays.day, row.day));
  }
  return { monday, before: rows.map((row) => row.session), after: sessions };
}

/**
 * Re-plans the week starting at `monday` and every stored week after it, since
 * each week starts from how the previous one ended. Returns the first week's
 * changes: that is the week the owner just edited.
 */
async function replanFrom(executor: Executor, monday: string, today: string): Promise<Replan | null> {
  const settings = await getPlanSettings(executor);
  const first = await replanWeek(executor, monday, today, settings);
  for (let next = addDays(monday, DAYS_IN_WEEK); next <= lastEditableMonday(today); next = addDays(next, DAYS_IN_WEEK)) {
    if ((await replanWeek(executor, next, today, settings)) === null) break;
  }
  return first;
}

/**
 * The plan for the week starting at `monday`. Current and upcoming weeks are
 * created on first view from the owner's defaults; a past week that was never
 * planned returns null rather than an invented history.
 */
export async function getWeek(monday: string, today: string): Promise<WeekPlan | null> {
  const plannable = monday >= firstEditableMonday(today) && monday <= lastEditableMonday(today);

  const days = await db().transaction(async (tx) => {
    if (plannable) {
      const settings = await getPlanSettings(tx);
      // Weeks build on each other, so fill any gap between this week and the requested one.
      for (let week = firstEditableMonday(today); week <= monday; week = addDays(week, DAYS_IN_WEEK)) {
        if ((await selectWeek(tx, week)).length !== DAYS_IN_WEEK) await createWeek(tx, week, settings);
      }
    }
    return selectWeek(tx, monday);
  });
  if (days.length !== DAYS_IN_WEEK) return null;

  const before = await sessionOn(db(), addDays(monday, -1));
  return { monday, days, notes: weekNotes(days.map((day) => day.session), before) };
}

/** Stored plan rows from `from` to `to`, oldest first. Unlike `getWeek` it never creates a week. */
export async function listPlanDays(from: string, to: string): Promise<PlanDay[]> {
  return db()
    .select()
    .from(planDays)
    .where(and(gte(planDays.day, from), lte(planDays.day, to)))
    .orderBy(asc(planDays.day));
}

/** Today's row, creating this week's plan first if it does not exist yet. */
export async function getPlanDay(day: string, today: string): Promise<PlanDay | null> {
  const week = await getWeek(weekStart(day), today);
  return week?.days.find((row) => row.day === day) ?? null;
}

/**
 * Changes one day and re-plans its week around the change. Calling a day off
 * clears its match, finished mark and manual pick. The session can then move,
 * and taking the day back leaves it open for the planner to fill.
 */
export async function updateDay(day: string, patch: DayPatch, today: string): Promise<Replan | null> {
  const monday = weekStart(day);
  await getWeek(monday, today);
  const values: DayPatch = patch.busy ? { ...patch, football: false, done: false, manual: false } : patch;

  return db().transaction(async (tx) => {
    const before = (await selectWeek(tx, monday)).map((row) => row.session);
    await tx
      .update(planDays)
      .set({ ...values, updatedAt: sql`now()` })
      .where(eq(planDays.day, day));
    const replan = await replanFrom(tx, monday, today);
    // Compared with the week as it was before this change, not only before the re-plan.
    return replan && { ...replan, before };
  });
}

/**
 * Does the session of a later day today instead and re-plans around it. The
 * later day is open again, so the planner may give it anything, including the
 * same session when its week is still short of it.
 */
export async function bringForward(session: Session, from: string, today: string): Promise<void> {
  await getWeek(weekStart(from), today);
  await db().transaction(async (tx) => {
    await tx
      .update(planDays)
      .set({ manual: false, updatedAt: sql`now()` })
      .where(and(eq(planDays.day, from), eq(planDays.session, session)));
    await tx
      .update(planDays)
      .set({ busy: false, manual: true, session, updatedAt: sql`now()` })
      .where(eq(planDays.day, today));
    await replanFrom(tx, weekStart(today), today);
  });
}

/** The session to suggest when the owner wants to train on a day the plan leaves free. */
export async function suggestTraining(day: string, today: string): Promise<Session> {
  const monday = weekStart(day);
  await getWeek(monday, today);
  const [rows, settings, before] = await Promise.all([selectWeek(db(), monday), getPlanSettings(), sessionOn(db(), addDays(monday, -1))]);
  return trainingFor({ days: rows.map((row) => toPlannerDay(row, today)), coachDayMode: settings.coachDayMode, before }, weekdayIndex(day));
}

/** Marks exactly these weekdays (0 = Monday) of one week as coaching days and re-plans it. */
export async function setCoachDays(monday: string, weekdays: readonly number[], today: string): Promise<Replan | null> {
  await getWeek(monday, today);
  return db().transaction(async (tx) => {
    for (let index = 0; index < DAYS_IN_WEEK; index++) {
      await tx
        .update(planDays)
        .set({ coach: weekdays.includes(index), updatedAt: sql`now()` })
        .where(eq(planDays.day, addDays(monday, index)));
    }
    return replanFrom(tx, monday, today);
  });
}

/** Saves the defaults for new weeks and re-plans stored weeks, since the coaching rule may have changed. */
export async function savePlanSettings(values: PlanDefaults, today: string): Promise<void> {
  await db().transaction(async (tx) => {
    await tx
      .insert(planSettings)
      .values({ id: 1, ...values })
      .onConflictDoUpdate({ target: planSettings.id, set: { ...values, updatedAt: sql`now()` } });
    await replanFrom(tx, firstEditableMonday(today), today);
  });
}
