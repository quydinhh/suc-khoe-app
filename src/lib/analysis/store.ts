import "server-only";
import { and, desc, eq, gt, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities as activityTable, analyses, dailyCheckins, type Analysis } from "@/db/schema";
import { getCheckin, listCheckinsSince } from "@/lib/checkins";
import { coachToday } from "@/lib/coach-data";
import { addDays } from "@/lib/dates";
import { getPlanDay, listPlanDays } from "@/lib/plan/week";
import { CYCLE_WEEKS, stageOf } from "@/lib/training/cycle";
import { EXERCISE_IDS } from "@/lib/training/exercises";
import { countsPerSide, LOADS } from "@/lib/training/loads";
import { sendToDevices } from "@/lib/push/store";
import { now } from "@/lib/today";
import type { AnalysisInput } from "./form";
import { plannedDay } from "./plan-day";

/** Six weeks shows a trend in weights and pace; four weeks is enough for sleep and heart rate. */
const TRAINING_DAYS = 42;
const CHECKIN_DAYS = 28;
const PLAN_DAYS_BACK = 14;
/** Far enough to always show the rest of this week. */
const PLAN_DAYS_AHEAD = 6;
const EARLIER_ANALYSES = 7;

export async function getAnalysis(day: string): Promise<Analysis | undefined> {
  const [row] = await db().select().from(analyses).where(eq(analyses.day, day));
  return row;
}

/** Whether watch numbers, a match or a run were saved after the analysis was written, such as a nap in the afternoon. */
async function hasNewNumbers(analysis: Analysis): Promise<boolean> {
  const saved = await Promise.all([
    db().select({ day: dailyCheckins.day }).from(dailyCheckins).where(gt(dailyCheckins.updatedAt, analysis.updatedAt)).limit(1),
    db().select({ day: activityTable.day }).from(activityTable).where(gt(activityTable.updatedAt, analysis.updatedAt)).limit(1),
  ]);
  return saved.some((rows) => rows.length > 0);
}

/** Saves today's analysis. It goes out as a notification too, unless it only corrects one of the same numbers. */
export async function saveAnalysis({ headline, points }: AnalysisInput): Promise<string> {
  const { day } = now();
  const [plan, earlier] = await Promise.all([getPlanDay(day, day), getAnalysis(day)]);
  const isNews = !earlier || (await hasNewNumbers(earlier));
  const values = { session: plan?.session ?? null, headline, points };
  await db()
    .insert(analyses)
    .values({ day, ...values })
    .onConflictDoUpdate({ target: analyses.day, set: { ...values, updatedAt: sql`now()` } });
  if (isNews) await sendToDevices({ title: "Claude nhận xét", body: headline, url: "/" });
  return day;
}

/** Everything worth analysing, as plain data. Empty fields are left out. */
export async function trainingSnapshot() {
  const { day, time } = now();
  // Comes first: it may create this week's plan, which the other reads rely on.
  const plan = await getPlanDay(day, day);
  const checkin = await getCheckin(day);
  const [{ cycle, notes, advice, lifts, activities, logs }, days, checkins, earlier, analysis] = await Promise.all([
    coachToday(plan, checkin),
    listPlanDays(addDays(day, -PLAN_DAYS_BACK), addDays(day, PLAN_DAYS_AHEAD)),
    listCheckinsSince(addDays(day, -CHECKIN_DAYS)),
    db()
      .select()
      .from(analyses)
      .where(and(gte(analyses.day, addDays(day, -EARLIER_ANALYSES)), lt(analyses.day, day)))
      .orderBy(desc(analyses.day)),
    getAnalysis(day),
  ]);
  const since = addDays(day, -TRAINING_DAYS);

  return {
    day,
    time,
    cycle: { name: stageOf(cycle).name, number: cycle.number, week: cycle.week, weeks: CYCLE_WEEKS, light: cycle.light },
    plan: days.map(plannedDay),
    checkins: checkins.map(compact),
    activities: activities.filter((activity) => activity.day >= since).map(compact),
    /** Exercises whose `kg` is the plates on one side, without the bar. */
    kgPerSide: EXERCISE_IDS.filter((id) => countsPerSide(LOADS[id])),
    strength: logs.filter((log) => log.day >= since).map(compact),
    appToday: { advice, notes: notes.map(({ title, text }) => ({ title, text })), lifts },
    earlierAnalyses: earlier.map(compact),
    /** What was already said today, and whether anything came in since. */
    todayAnalysis: analysis ? { ...compact(analysis), newNumbers: await hasNewNumbers(analysis) } : null,
  };
}

/** Drops nulls and bookkeeping columns, which only cost the reader time. */
function compact<Row extends object>(row: Row): Partial<Row> {
  const skipped = new Set(["createdAt", "updatedAt", "source"]);
  return Object.fromEntries(Object.entries(row).filter(([key, value]) => value !== null && !skipped.has(key))) as Partial<Row>;
}
