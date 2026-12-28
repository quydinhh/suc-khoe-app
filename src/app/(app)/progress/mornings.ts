import "server-only";
import type { DailyCheckin } from "@/db/schema";
import { chartsOf, ENOUGH_SLEEP, MEASURES, type Chart } from "@/lib/charts";
import { listCheckinsSince } from "@/lib/checkins";
import { addDays } from "@/lib/dates";
import { DAYS_IN_WEEK } from "@/lib/plan/planner";
import { usualBefore, type Range } from "@/lib/training/usual";
import { daysMissing, formatMinutes, formatSinceNoon, LONGEST_RANGE, measureTrend, minutesSinceNoon, spreadOf, TREND_RANGES, type Point } from "@/lib/trends";

export type MeasureName = keyof typeof MEASURES;

const COLUMN = { sleep: "sleepMinutes", hrv: "hrvMs", heart: "restingHr" } as const satisfies Record<MeasureName, keyof DailyCheckin>;

export type Mornings = {
  day: string;
  /** Of the longest range to choose from, oldest first. */
  checkins: DailyCheckin[];
  /** This morning's. */
  now: DailyCheckin | undefined;
  of: (name: MeasureName) => { value: number | null; known: Point[]; usual: Range | null };
};

export async function loadMornings(day: string): Promise<Mornings> {
  const checkins = await listCheckinsSince(addDays(day, 1 - LONGEST_RANGE * DAYS_IN_WEEK), day);
  const now = checkins.find((row) => row.day === day);
  const usual = usualBefore(day, checkins);
  return {
    day,
    checkins,
    now,
    of: (name) => ({
      value: now?.[COLUMN[name]] ?? null,
      known: checkins.flatMap((row) => {
        const value = row[COLUMN[name]];
        return value === null ? [] : [{ day: row.day, value }];
      }),
      usual: name === "sleep" ? null : usual[name === "hrv" ? "hrvMs" : "restingHr"],
    }),
  };
}

/** For sleep the band is what is enough, and that holds for the average of a week too. */
export function chartsFor(name: MeasureName, mornings: Mornings): Chart[] {
  const { known, usual } = mornings.of(name);
  return name === "sleep" ? chartsOf(MEASURES.sleep, known, mornings.day, ENOUGH_SLEEP, true) : chartsOf(MEASURES[name], known, mornings.day, usual);
}

/** When the nights usually start. How regular that is says more than whether it moves. */
export function bedtime({ checkins, day }: Mornings, range: 0 | 1): { value: string; note: string } {
  const { weeks } = TREND_RANGES[range];
  const known = checkins.flatMap((row) => (row.bedTime === null ? [] : [{ day: row.day, value: minutesSinceNoon(row.bedTime) }]));
  const trend = measureTrend(known, day, weeks);
  const spread = spreadOf(known, day, weeks);
  if (!trend || spread === null) return { value: "–", note: `Cần thêm ${daysMissing(known, day, weeks)} sáng có số` };
  return { value: formatSinceNoon(trend.average), note: `Thường lệch ${formatMinutes(spread)}` };
}
