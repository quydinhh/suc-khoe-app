import "server-only";
import { cache } from "react";
import { and, asc, eq, gte, lt, lte, sql } from "drizzle-orm";
import { db, inTransaction, type Executor, type Transaction } from "@/db";
import { activities, exerciseLogs, planDays, planSettings, type PlanDay } from "@/db/schema";
import { readState, writeState } from "@/lib/app-state";
import { getIllness, isIll } from "@/lib/checkins";
import { addDays, weekdayIndex, weekStart } from "@/lib/dates";
import { mainSetsOnly } from "@/lib/training/progression";
import { DAYS_IN_WEEK, planDays as layOut, trainingFor, weekNotes, type PlanDayInput, type PlanNote } from "./planner";
import { daysOffFrom, type DaysOff } from "./days-off";
import type { PlanDefaults } from "./form";
import { isHighIntensity, isStrength, type Session } from "./sessions";

/** How many weeks ahead of the current one can be planned and edited. */
export const WEEKS_AHEAD = 3;

/** Every week is laid out together with this many after it. */
const LOOKAHEAD_WEEKS = 3;

/** How far back the last strength session, matches and rest days still count. */
const HISTORY_DAYS = 14;

/** Raise this when the planning rules change, so stored weeks are laid out again. */
const PLANNER_VERSION = 5;
const REFRESHED_KEY = "plan_refreshed";

export type WeekPlan = { monday: string; days: PlanDay[]; notes: PlanNote[] };

/** A re-planned week: the sessions before and after, Monday first. */
export type Replan = { monday: string; before: Session[]; after: Session[] };

export type DayPatch = Partial<Pick<PlanDay, "football" | "coach" | "busy" | "done" | "manual" | "session">>;

/** Any fixed number: whoever changes the plan holds the lock with this one. */
const PLAN_LOCK = 7201;

/**
 * The owner's usual week until they change it in settings. No day has a match
 * until the owner picks one, and a day spent coaching leaves no time to train.
 */
const DEFAULT_SETTINGS: PlanDefaults = {
  defaultFootballDays: [],
  defaultCoachDays: [],
  coachDayMode: "none",
};

/**
 * Runs one change of the plan by itself, all or nothing. The days of a plan
 * depend on each other, so a second change waits until this one is saved, and
 * whatever decides on a change has to be read in here too. Everything inside
 * uses `tx`, and never calls `changePlan` again: that would wait for itself.
 */
export async function changePlan<Result>(change: (tx: Transaction) => Promise<Result>): Promise<Result> {
  return inTransaction(async (tx) => {
    await tx.execute(sql`set local lock_timeout = '8s'`);
    await tx.execute(sql`select pg_advisory_xact_lock(${PLAN_LOCK})`);
    return change(tx);
  });
}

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

/** What was recorded on a day. Of several sessions the most telling one leads: a lift, then a match, then a run. */
type Recorded = ReadonlyMap<string, { session: Session; intenseToo: boolean }>;

const TELLING: readonly Session[] = ["zone2", "match_sim", "football", "strength_a", "strength_b"];

/** What was really done on each day from `from` to today, whatever the plan said. */
async function recordedSince(executor: Executor, from: string, today: string): Promise<Recorded> {
  const moved = await executor
    .select({ day: activities.day, session: activities.session })
    .from(activities)
    .where(and(gte(activities.day, from), lte(activities.day, today)));
  const lifted = mainSetsOnly(
    await executor.select().from(exerciseLogs).where(and(gte(exerciseLogs.day, from), lte(exerciseLogs.day, today))),
  );
  const byDay = Map.groupBy([...moved, ...lifted], ({ day }) => day);
  return new Map(
    [...byDay].map(([day, records]) => {
      const sessions = records.map(({ session }) => session).sort((a, b) => TELLING.indexOf(b) - TELLING.indexOf(a));
      return [day, { session: sessions[0], intenseToo: isStrength(sessions[0]) && sessions.some(isHighIntensity) }];
    }),
  );
}

/** A day with a record holds what was recorded. Today only once it was a lift: a match does not replace strength that is still due. */
function withRecord(input: PlanDayInput, day: string, today: string, recorded: Recorded): PlanDayInput {
  const record = recorded.get(day);
  if (!record || (day === today && !isStrength(record.session))) return input;
  return { ...input, busy: false, locked: record.session, intenseToo: record.intenseToo };
}

/** The days before `monday` as they went, oldest first and ending on the Sunday. */
async function historyBefore(executor: Executor, monday: string, today: string, recorded: Recorded): Promise<Session[]> {
  const rows = await executor
    .select()
    .from(planDays)
    .where(and(gte(planDays.day, addDays(monday, -HISTORY_DAYS)), lt(planDays.day, monday)))
    .orderBy(asc(planDays.day));
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const first = [...byDay.keys(), ...recorded.keys()].filter((day) => day < monday).sort()[0];
  if (!first) return [];
  const history: Session[] = [];
  for (let day = first; day < monday; day = addDays(day, 1)) {
    const row = byDay.get(day);
    history.push(recorded.get(day)?.session ?? (row ? sessionHeld(row, today) : "rest"));
  }
  return history;
}

/** What a past day is shown as: its planned session, unless a match was added or taken off after the fact. */
function pastSession(row: PlanDay): Session {
  if (row.football) return "football";
  return row.session === "football" ? "rest" : row.session;
}

/**
 * What a day counts as when planning around it. Training that was never marked
 * as done did not happen, so it is still due. A match is the exception: it may
 * have been played without a picture, and the legs pay for it either way.
 */
function sessionHeld(row: PlanDay, today: string): Session {
  if (row.busy) return "rest";
  if (row.day >= today) return row.session;
  const session = pastSession(row);
  return row.done || session === "football" ? session : "rest";
}

function toPlannerDay(row: PlanDay, today: string): PlanDayInput {
  const flags = { football: row.football, coach: row.coach, busy: row.busy };
  if (row.busy) return { ...flags, locked: null };
  if (row.day < today) return { ...flags, locked: sessionHeld(row, today) };
  if (row.done || row.manual) return { ...flags, locked: row.session };
  return { ...flags, locked: null };
}

/** A week nobody has changed yet: the owner's default match and coaching days. */
function defaultWeek(settings: PlanDefaults): PlanDayInput[] {
  return Array.from({ length: DAYS_IN_WEEK }, (_, index) => ({
    football: settings.defaultFootballDays.includes(index),
    coach: settings.defaultCoachDays.includes(index),
    busy: false,
    locked: null,
  }));
}

/** The planner's view of `count` weeks from `monday` on; weeks not stored yet follow the defaults. */
async function weeksFrom(executor: Executor, monday: string, count: number, today: string, settings: PlanDefaults, recorded: Recorded): Promise<PlanDayInput[]> {
  const rows = await executor
    .select()
    .from(planDays)
    .where(and(gte(planDays.day, monday), lt(planDays.day, addDays(monday, count * DAYS_IN_WEEK))));
  const byDay = new Map(rows.map((row) => [row.day, toPlannerDay(row, today)]));
  return Array.from({ length: count }, () => defaultWeek(settings))
    .flat()
    .map((day, index) => {
      const date = addDays(monday, index);
      return withRecord(byDay.get(date) ?? day, date, today, recorded);
    });
}

async function createWeek(executor: Executor, monday: string, today: string, settings: PlanDefaults): Promise<void> {
  const recorded = await recordedSince(executor, addDays(monday, -HISTORY_DAYS), today);
  const days = await weeksFrom(executor, monday, 1 + LOOKAHEAD_WEEKS, today, settings, recorded);
  const sessions = layOut({ days, coachDayMode: settings.coachDayMode, before: await historyBefore(executor, monday, today, recorded) });
  await executor
    .insert(planDays)
    .values(
      defaultWeek(settings).map(({ football, coach }, index) => ({ day: addDays(monday, index), football, coach, session: sessions[index] })),
    )
    .onConflictDoNothing();
}

/**
 * What a day is shown as once its week was laid out again. A record tells the
 * planner what was done, but it does not rewrite what the day was meant for.
 * Only when that is gone, such as a match taken off, the record takes its place.
 */
function sessionShown(row: PlanDay, planned: Session, today: string, recorded: Recorded): Session {
  if (row.day > today) return planned;
  if (row.busy) return "rest";
  const record = recorded.get(row.day)?.session;
  if (row.day === today && !(record && isStrength(record))) return planned;
  const session = pastSession(row);
  return session === "rest" && !row.manual && record ? record : session;
}

/**
 * Lays out the week starting at `monday` and every stored week after it again,
 * as one plan. Returns the first week's changes: that is the week the owner
 * just edited. Null when that week has no rows yet.
 */
async function replanFrom(executor: Executor, monday: string, today: string): Promise<Replan | null> {
  const settings = await getPlanSettings(executor);
  const stored = await executor
    .select()
    .from(planDays)
    .where(and(gte(planDays.day, monday), lte(planDays.day, addDays(lastEditableMonday(today), DAYS_IN_WEEK - 1))))
    .orderBy(asc(planDays.day));
  if (stored.length < DAYS_IN_WEEK) return null;

  const weeks = Math.ceil(stored.length / DAYS_IN_WEEK) + LOOKAHEAD_WEEKS;
  const recorded = await recordedSince(executor, addDays(monday, -HISTORY_DAYS), today);
  const planned = layOut({
    days: await weeksFrom(executor, monday, weeks, today, settings, recorded),
    coachDayMode: settings.coachDayMode,
    before: await historyBefore(executor, monday, today, recorded),
  });
  const sessions = stored.map((row, index) => sessionShown(row, planned[index], today, recorded));

  for (const [index, row] of stored.entries()) {
    const session = sessions[index];
    if (row.session === session) continue;
    const isRecorded = recorded.get(row.day)?.session === session;
    await executor
      .update(planDays)
      .set({ session, ...(isRecorded ? { done: true } : {}), updatedAt: sql`now()` })
      .where(eq(planDays.day, row.day));
  }
  return { monday, before: stored.slice(0, DAYS_IN_WEEK).map((row) => row.session), after: sessions.slice(0, DAYS_IN_WEEK) };
}

/**
 * Lays the plan out again on the first look of every day, so training that was
 * skipped without a word finds a new day, and after the rules have changed.
 */
async function refreshPlan(tx: Transaction, today: string): Promise<void> {
  if (await isRefreshed(tx, today)) return;
  await restWhileIll(tx, today);
  await replanFrom(tx, firstEditableMonday(today), today);
  await writeState(REFRESHED_KEY, refreshStamp(today), tx);
}

/** What a day off leaves of a day. */
const DAY_OFF = { busy: true, football: false, done: false, manual: false } as const;

/** Nobody has to call off every single day of an illness: it goes on until the owner is well again. */
async function restWhileIll(tx: Transaction, today: string): Promise<void> {
  const illness = await getIllness(today, tx);
  if (!isIll(illness)) return;
  await callOff(tx, addDays(today, 1 - illness.days), today);
}

/** Calls off the days from `from` to `to`, except the ones that were trained. */
async function callOff(tx: Transaction, from: string, to: string): Promise<void> {
  await tx
    .update(planDays)
    .set({ ...DAY_OFF, updatedAt: sql`now()` })
    .where(and(gte(planDays.day, from), lte(planDays.day, to), eq(planDays.done, false), eq(planDays.busy, false)));
}

const refreshStamp = (today: string) => `${PLANNER_VERSION}:${today}`;

async function isRefreshed(executor: Executor, today: string): Promise<boolean> {
  return (await readState(REFRESHED_KEY, executor)) === refreshStamp(today);
}

/** Creates the weeks up to the one starting at `monday` that are not stored yet, and does the day's refresh. */
export async function prepareWeek(tx: Transaction, monday: string, today: string): Promise<void> {
  if (!isEditableDay(monday, today)) return;
  const settings = await getPlanSettings(tx);
  // Weeks build on each other, so fill any gap between this week and the requested one.
  for (let week = firstEditableMonday(today); week <= monday; week = addDays(week, DAYS_IN_WEEK)) {
    if ((await selectWeek(tx, week)).length !== DAYS_IN_WEEK) await createWeek(tx, week, today, settings);
  }
  await refreshPlan(tx, today);
}

/**
 * The plan for the week starting at `monday`. Current and upcoming weeks are
 * created on first view from the owner's defaults; a past week that was never
 * planned returns null rather than an invented history. Memoized while one page
 * renders, so changes of the plan read through their own `tx` instead.
 */
export const getWeek = cache(async (monday: string, today: string): Promise<WeekPlan | null> => {
  const plannable = isEditableDay(monday, today);
  // Most looks change nothing, so they read without waiting for the lock.
  const settled = !plannable || (await isRefreshed(db(), today));
  let days = settled ? await selectWeek(db(), monday) : [];
  if (plannable && days.length !== DAYS_IN_WEEK) {
    days = await changePlan(async (tx) => {
      await prepareWeek(tx, monday, today);
      return selectWeek(tx, monday);
    });
  }
  if (days.length !== DAYS_IN_WEEK) return null;

  const before = await sessionOn(db(), addDays(monday, -1));
  return { monday, days, notes: weekNotes(days.map((day) => day.session), before) };
});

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

/** The row of `day` to decide a change on, inside `changePlan`. */
export async function planDayToChange(tx: Transaction, day: string, today: string): Promise<PlanDay | null> {
  await prepareWeek(tx, weekStart(day), today);
  const [row] = await tx.select().from(planDays).where(eq(planDays.day, day));
  return row ?? null;
}

/**
 * Changes one day and re-plans its week around the change. Calling a day off
 * clears its match, finished mark and manual pick. The session can then move,
 * and taking the day back leaves it open for the planner to fill.
 */
export async function updateDay(tx: Transaction, day: string, patch: DayPatch, today: string): Promise<Replan | null> {
  // An older week is history: it can still be marked, but only the weeks from this one on are laid out again.
  const monday = [weekStart(day), firstEditableMonday(today)].sort()[1];
  await prepareWeek(tx, monday, today);
  const values: DayPatch = patch.busy ? { ...patch, ...DAY_OFF } : patch;

  const before = (await selectWeek(tx, monday)).map((row) => row.session);
  await tx
    .update(planDays)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(planDays.day, day));
  const replan = await replanFrom(tx, monday, today);
  // Compared with the week as it was before this change, not only before the re-plan.
  return replan && { ...replan, before };
}

/** Changes several days as one and lays the plan out again. Compared with the first week as it was before. */
async function updateDays(tx: Transaction, from: string, to: string, today: string, change: () => Promise<void>): Promise<Replan | null> {
  const monday = [weekStart(from), firstEditableMonday(today)].sort()[1];
  await prepareWeek(tx, weekStart(to), today);
  const before = (await selectWeek(tx, monday)).map((row) => row.session);
  await change();
  const replan = await replanFrom(tx, monday, today);
  return replan && { ...replan, before };
}

/** Calls off every day from `from` to `to`, such as for a trip. */
export async function takeDaysOff(tx: Transaction, from: string, to: string, today: string): Promise<Replan | null> {
  return updateDays(tx, from, to, today, () => callOff(tx, from, to));
}

/** For each of `days` that is off, the days off in a row from there on. */
export async function daysOff(days: readonly Pick<PlanDay, "day" | "busy">[], today: string, executor: Executor = db()): Promise<Map<string, DaysOff>> {
  const off = days.filter((row) => row.busy);
  if (off.length === 0) return new Map();
  const last = addDays(lastEditableMonday(today), DAYS_IN_WEEK - 1);
  const rows = await executor.select({ day: planDays.day, busy: planDays.busy }).from(planDays).where(gte(planDays.day, off[0].day));
  const found = off.map(({ day }) => [day, daysOffFrom(day, rows, last)] as const);
  return new Map(found.filter((entry): entry is [string, DaysOff] => entry[1] !== null));
}

/** A day off that is open again gets its usual match back: calling it off forgot whether there was one. */
export async function openAgain(tx: Transaction, day: string): Promise<DayPatch> {
  const { defaultFootballDays } = await getPlanSettings(tx);
  return { busy: false, football: defaultFootballDays.includes(weekdayIndex(day)) };
}

/** Takes the days off from `from` on back. */
export async function endDaysOff(tx: Transaction, from: string, today: string): Promise<Replan | null> {
  const to = (await daysOff([{ day: from, busy: true }], today, tx)).get(from)?.until ?? from;
  return updateDays(tx, from, to, today, async () => {
    for (let day = from; day <= to; day = addDays(day, 1)) {
      await tx
        .update(planDays)
        .set({ ...(await openAgain(tx, day)), updatedAt: sql`now()` })
        .where(eq(planDays.day, day));
    }
  });
}

/** Lays the plan out again after a record that changes no mark. */
export async function replanAround(tx: Transaction, today: string): Promise<void> {
  const monday = firstEditableMonday(today);
  await prepareWeek(tx, monday, today);
  await replanFrom(tx, monday, today);
}

/**
 * Does the session of a later day today instead and re-plans around it. The
 * later day is open again, so the planner may give it anything, including the
 * same session when its week is still short of it.
 */
export async function bringForward(tx: Transaction, session: Session, from: string, today: string): Promise<void> {
  await prepareWeek(tx, weekStart(from), today);
  await tx
    .update(planDays)
    .set({ manual: false, updatedAt: sql`now()` })
    .where(and(eq(planDays.day, from), eq(planDays.session, session)));
  await tx
    .update(planDays)
    .set({ busy: false, manual: true, session, updatedAt: sql`now()` })
    .where(eq(planDays.day, today));
  await replanFrom(tx, weekStart(today), today);
}

/** The session to suggest when the owner wants to train on a day the plan leaves free. */
export async function suggestTraining(tx: Transaction, day: string, today: string): Promise<Session> {
  const monday = weekStart(day);
  await prepareWeek(tx, monday, today);
  const settings = await getPlanSettings(tx);
  const recorded = await recordedSince(tx, addDays(monday, -HISTORY_DAYS), today);
  const days = await weeksFrom(tx, monday, 1 + LOOKAHEAD_WEEKS, today, settings, recorded);
  const before = await historyBefore(tx, monday, today, recorded);
  return trainingFor({ days, coachDayMode: settings.coachDayMode, before }, weekdayIndex(day));
}

/** Marks exactly these weekdays (0 = Monday) of one week as coaching days and re-plans it. */
export async function setCoachDays(tx: Transaction, monday: string, weekdays: readonly number[], today: string): Promise<Replan | null> {
  await prepareWeek(tx, monday, today);
  for (let index = 0; index < DAYS_IN_WEEK; index++) {
    await tx
      .update(planDays)
      .set({ coach: weekdays.includes(index), updatedAt: sql`now()` })
      .where(eq(planDays.day, addDays(monday, index)));
  }
  return replanFrom(tx, monday, today);
}

/**
 * Gives the stored days from today on the new usual week. A day that differs
 * from the old one was changed by hand and stays, like a day that is over,
 * called off or picked by hand.
 */
async function moveUsualDays(tx: Transaction, before: PlanDefaults, after: PlanDefaults, today: string): Promise<void> {
  const rows = await tx.select().from(planDays).where(gte(planDays.day, today));
  for (const row of rows) {
    const index = weekdayIndex(row.day);
    const isOpen = !row.busy && !row.done && !row.manual;
    const football = isOpen && row.football === before.defaultFootballDays.includes(index) ? after.defaultFootballDays.includes(index) : row.football;
    const coach = row.coach === before.defaultCoachDays.includes(index) ? after.defaultCoachDays.includes(index) : row.coach;
    if (football === row.football && coach === row.coach) continue;
    await tx.update(planDays).set({ football, coach, updatedAt: sql`now()` }).where(eq(planDays.day, row.day));
  }
}

/** Saves the owner's usual week and lays out every day from today on by it. */
export async function savePlanSettings(values: PlanDefaults, today: string): Promise<void> {
  await changePlan(async (tx) => {
    await moveUsualDays(tx, await getPlanSettings(tx), values, today);
    await tx
      .insert(planSettings)
      .values({ id: 1, ...values })
      .onConflictDoUpdate({ target: planSettings.id, set: { ...values, updatedAt: sql`now()` } });
    await replanFrom(tx, firstEditableMonday(today), today);
  });
}
