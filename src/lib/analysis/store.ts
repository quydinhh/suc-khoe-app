import "server-only";
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { db, inTransaction } from "@/db";
import { analyses, type Activity, type Analysis } from "@/db/schema";
import { namedZones } from "@/lib/activity-form";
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
import { hasNewNumbers, noteAnalysisSaved, noteNumbersRead } from "./freshness";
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

/** What Claude wrote before, newest first. */
export async function listAnalyses(count: number): Promise<Analysis[]> {
  return db().select().from(analyses).orderBy(desc(analyses.day)).limit(count);
}

/** Saves today's analysis. It goes out as a notification too, unless it only corrects one of the same numbers. */
export async function saveAnalysis({ headline, points }: AnalysisInput): Promise<string> {
  const { day } = now();
  const [plan, earlier] = await Promise.all([getPlanDay(day, day), getAnalysis(day)]);
  const isNews = !earlier || (await hasNewNumbers(earlier));
  const values = { session: plan?.session ?? null, headline, points };
  await inTransaction(async (tx) => {
    await tx
      .insert(analyses)
      .values({ day, ...values })
      .onConflictDoUpdate({ target: analyses.day, set: { ...values, updatedAt: sql`now()` } });
    await noteAnalysisSaved(tx);
  });
  if (isNews) await sendToDevices({ title: "Claude nhận xét", body: headline, url: "/" });
  return day;
}

/** Everything worth analysing, as plain data. Empty fields are left out. */
export async function trainingSnapshot() {
  const { day, time } = now();
  const readAt = new Date();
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
  const newNumbers = analysis !== undefined && (await hasNewNumbers(analysis));
  await noteNumbersRead(readAt, advice);

  return {
    day,
    time,
    cycle: { name: stageOf(cycle).name, number: cycle.number, week: cycle.week, weeks: CYCLE_WEEKS, light: cycle.light },
    plan: days.map(plannedDay),
    checkins: checkins.map(compact),
    activities: activities.filter((activity) => activity.day >= since).map(withNamedZones),
    /** Exercises whose `kg` is the plates on one side, without the bar. */
    kgPerSide: EXERCISE_IDS.filter((id) => countsPerSide(LOADS[id])),
    strength: logs.filter((log) => log.day >= since).map(compact),
    appToday: { advice, notes: notes.map(({ title, text }) => ({ title, text })), lifts },
    earlierAnalyses: earlier.map(compact),
    /** What was already said today, and whether anything came in since. */
    todayAnalysis: analysis ? { ...compact(analysis), newNumbers } : null,
  };
}

function withNamedZones(activity: Activity) {
  const { zone1Minutes, zone2Minutes, zone3Minutes, zone4Minutes, zone5Minutes, ...rest } = activity;
  const heartZoneMinutes = namedZones({ zone1Minutes, zone2Minutes, zone3Minutes, zone4Minutes, zone5Minutes });
  return { ...compact(rest), ...(Object.keys(heartZoneMinutes).length > 0 ? { heartZoneMinutes } : {}) };
}

/** Drops nulls and bookkeeping columns, which only cost the reader time. */
function compact<Row extends object>(row: Row): Partial<Row> {
  const skipped = new Set(["createdAt", "updatedAt", "source"]);
  return Object.fromEntries(Object.entries(row).filter(([key, value]) => value !== null && !skipped.has(key))) as Partial<Row>;
}
