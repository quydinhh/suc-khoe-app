import { addDays, daysBetween, formatDurationVi, weekStart } from "@/lib/dates";
import { DAYS_IN_WEEK } from "@/lib/plan/planner";
import type { Session } from "@/lib/plan/sessions";
import type { ExerciseSetLog } from "@/lib/training/coach";
import type { Workout } from "@/lib/training/conditioning";
import { recordedOn } from "@/lib/training/results";

export type Point = { day: string; value: number };

/** The ranges to choose from. The first one is shown day by day, a longer one week by week. */
export const TREND_RANGES = [
  { weeks: 4, label: "4 tuần" },
  { weeks: 13, label: "3 tháng" },
] as const;
export const LONGEST_RANGE = TREND_RANGES[1].weeks;

/** Fewer values than this say more about single nights than about the owner. */
const MIN_VALUES = 7;
/** Fewer days apart than this cannot show a direction. */
const MIN_DAYS = 14;
/**
 * How many standard errors a slope has to be away from flat to be called a change.
 * One night resembles the one before, so the usual 2 would call noise a change one time in seven; 3 does so one time in thirty.
 */
const CLEAR = 3;

export type Trend = {
  average: number;
  /** Over the whole range, 0 while it is lost in the ups and downs, null while there is too little to tell. */
  change: number | null;
  /** How many values it is based on. */
  count: number;
  line: Point[];
};

/** The average of `points`, which are oldest first, and where a straight line through them goes. */
function summarize(points: readonly Point[], line: readonly Point[]): Trend {
  const count = points.length;
  const xs = points.map(({ day }) => daysBetween(points[0].day, day));
  const span = xs[count - 1];
  const average = points.reduce((sum, { value }) => sum + value, 0) / count;
  const trend = { average, count, line: [...line] };
  if (count < MIN_VALUES || span < MIN_DAYS) return { ...trend, change: null };

  const middle = xs.reduce((sum, x) => sum + x, 0) / count;
  const spread = xs.reduce((sum, x) => sum + (x - middle) ** 2, 0);
  const slope = points.reduce((sum, { value }, i) => sum + (xs[i] - middle) * (value - average), 0) / spread;
  const rest = points.reduce((sum, { value }, i) => sum + (value - average - slope * (xs[i] - middle)) ** 2, 0);
  const error = Math.sqrt(rest / (count - 2) / spread);
  return { ...trend, change: Math.abs(slope) > CLEAR * error ? slope * span : 0 };
}

/** One point for every seven days, counted back from today. */
function weekly(points: readonly Point[], today: string): Point[] {
  const blocks = new Map<number, number[]>();
  for (const { day, value } of points) {
    const block = Math.floor(daysBetween(day, today) / DAYS_IN_WEEK);
    blocks.set(block, [...(blocks.get(block) ?? []), value]);
  }
  return [...blocks]
    .sort(([a], [b]) => b - a)
    .map(([block, values]) => ({ day: addDays(today, -block * DAYS_IN_WEEK), value: values.reduce((sum, value) => sum + value, 0) / values.length }));
}

/**
 * One measurement of the watch over the last `weeks`. `known` holds only the days that have it, oldest first:
 * a day without a number is unknown, not zero. Null while there are too few.
 */
export function measureTrend(known: readonly Point[], today: string, weeks: number): Trend | null {
  const points = inRange(known, today, weeks);
  if (points.length < MIN_VALUES) return null;
  return summarize(points, weeks > TREND_RANGES[0].weeks ? weekly(points, today) : points);
}

const DAY_MINUTES = 24 * 60;
/** Nobody goes to bed for the night around noon, so counting from there keeps 23:50 and 00:10 close together. */
const NOON = DAY_MINUTES / 2;

/** "23:40:00" as minutes since noon. */
export function minutesSinceNoon(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours * 60 + minutes + NOON) % DAY_MINUTES;
}

/** "23:40" for minutes since noon. */
export function formatSinceNoon(value: number): string {
  const minutes = (Math.round(value) + NOON) % DAY_MINUTES;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** How far a value of `known` usually is from their average (one standard deviation), null while there are too few. */
export function spreadOf(known: readonly Point[], today: string, weeks: number): number | null {
  const values = inRange(known, today, weeks).map(({ value }) => value);
  if (values.length < MIN_VALUES) return null;
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1));
}

export function inRange(points: readonly Point[], today: string, weeks: number): Point[] {
  return points.filter(({ day }) => day <= today && daysBetween(day, today) < weeks * DAYS_IN_WEEK);
}

/** How many more days with a number it takes until there is something to show. */
export const daysMissing = (known: readonly Point[], today: string, weeks: number) => Math.max(0, MIN_VALUES - inRange(known, today, weeks).length);

type PlannedDay = { day: string; session: Session; done: boolean };

/**
 * Sessions done in each whole week since the owner started, oldest first: what the plan has as done and what was recorded beside it,
 * the same as in the summary of a week. This week is left out, or it would look like a bad one until Sunday.
 */
export function sessionsPerWeek(
  { firstDay, today, weeks }: { firstDay: string; today: string; weeks: number },
  plan: readonly PlannedDay[],
  logs: readonly ExerciseSetLog[],
  workouts: readonly Workout[],
): Point[] {
  const thisWeek = weekStart(today);
  return Array.from({ length: weeks }, (_, i) => addDays(thisWeek, (i - weeks) * DAYS_IN_WEEK))
    .filter((monday) => monday >= firstDay)
    .map((monday) => {
      const days = Array.from({ length: DAYS_IN_WEEK }, (_, i) => addDays(monday, i));
      const value = days.reduce((sum, day) => {
        const planned = plan.filter((row) => row.day === day && row.done && row.session !== "rest").map((row) => row.session);
        return sum + new Set([...planned, ...recordedOn(day, logs, workouts)]).size;
      }, 0);
      return { day: monday, value };
    });
}

/** The weeks of `sessionsPerWeek` as a trend, or null before the first whole week. */
export function sessionTrend(perWeek: readonly Point[]): Trend | null {
  return perWeek.length === 0 ? null : summarize(perWeek, perWeek);
}

const oneDecimal = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

export const formatMinutes = (minutes: number) => formatDurationVi(Math.round(minutes));
export const formatBeats = (beats: number) => `${Math.round(beats)} bpm`;
export const formatMs = (ms: number) => `${Math.round(ms)} ms`;
export const formatSessions = (sessions: number) => `${oneDecimal.format(sessions)} buổi`;

/** "Giảm 3 nhịp/phút". What rounds to nothing is no change. */
export function formatChange(change: number, format: (value: number) => string): string {
  const size = format(Math.abs(change));
  return size === format(0) ? "Chưa thay đổi rõ" : `${change > 0 ? "Tăng" : "Giảm"} ${size}`;
}
