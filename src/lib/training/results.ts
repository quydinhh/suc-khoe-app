import type { ActivityMetrics, CardioSession } from "@/lib/activity-form";
import { displayNumber, isCardioSession } from "@/lib/activity-form";
import { isStrength, type Session } from "@/lib/plan/sessions";
import type { ExerciseSetLog } from "./coach";
import type { Cycle } from "./cycle";
import type { ExerciseId } from "./exercises";
import { mainPrescriptions } from "./guides";
import { countsPerSide, LOADS } from "./loads";
import { exerciseChoices } from "./next";
import { formatSets, type LoggedSet } from "./progression";

export type Stat = { value: string; unit: string };

/** What a day's session came to: the sets of every exercise, or the numbers of a match or run. */
export type SessionResult =
  | { kind: "lifts"; lifts: { exercise: ExerciseId; held: boolean; perSide: boolean; sets: Pick<LoggedSet, "kg" | "amount">[] }[] }
  | { kind: "activity"; stats: Stat[] };

type RecordedActivity = ActivityMetrics & { day: string; session: CardioSession };

export function formatLog(log: ExerciseSetLog): string {
  return formatSets(log.sets, LOADS[log.exercise]);
}

/** The three numbers that say most about a match or run, as far as they are known. */
function activityStats({ distanceKm, durationMinutes, avgHr, calories }: ActivityMetrics): Stat[] {
  return [
    distanceKm === null ? null : { value: displayNumber(distanceKm), unit: "km" },
    durationMinutes === null ? null : { value: String(durationMinutes), unit: "phút" },
    avgHr === null ? null : { value: String(avgHr), unit: "nhịp/phút" },
    calories === null ? null : { value: displayNumber(calories), unit: "kcal" },
  ]
    .filter((stat) => stat !== null)
    .slice(0, 3);
}

/** "6,45 km · 70 phút · 160 nhịp/phút" */
export function formatActivity(metrics: ActivityMetrics): string {
  return activityStats(metrics)
    .map(({ value, unit }) => `${value} ${unit}`)
    .join(" · ");
}

/** The sessions recorded on `day`, whatever the plan said. */
export function recordedOn(day: string, logs: readonly ExerciseSetLog[], activities: readonly { day: string; session: CardioSession }[]): Session[] {
  return [...new Set([...logs, ...activities].filter((record) => record.day === day).map((record) => record.session))];
}

/** Whether another match or run was recorded on a day meant for one: it took its place. A lift does not, since both fit in a day. */
export function isReplaced({ day, session }: { day: string; session: Session }, activities: readonly { day: string; session: CardioSession }[]): boolean {
  return isCardioSession(session) && activities.some((activity) => activity.day === day && activity.session !== session);
}

export type ExtraSession = { session: Session; text: string };

/** Sessions recorded on a day beside the one it was planned for. */
export function extraSessions(plan: { day: string; session: Session }, logs: readonly ExerciseSetLog[], activities: readonly RecordedActivity[]): ExtraSession[] {
  return recordedOn(plan.day, logs, activities)
    .filter((session) => session !== plan.session)
    .map((session) => {
      const activity = activities.find((candidate) => candidate.day === plan.day && candidate.session === session);
      const lifts = logs.filter((log) => log.day === plan.day && log.session === session).length;
      return { session, text: activity ? formatActivity(activity) : `${lifts} bài` };
    });
}

/** Position of an exercise in the session's program; alternatives share their lift's place and extras come last. */
function programOrder(session: Session, exercise: ExerciseSetLog["exercise"]): number {
  const index = mainPrescriptions(session).findIndex((item) => exerciseChoices(item).includes(exercise));
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

/** `lifts` and `sets` are what was recorded; `left` is how many of the `planned` lifts are still open, 0 once the session is over. */
export type StrengthProgress = { lifts: number; sets: number; planned: number; left: number };

/** Nobody rests this long between two sets, so whatever is still open by then was left out. */
const SESSION_OVER = 45 * 60_000;

/** How far a strength session has come, or null before its first set. That set already counts as training in the plan, but the session is not finished with it. */
export function strengthProgress(
  { day, session }: { day: string; session: Session },
  logs: readonly ExerciseSetLog[],
  cycle: Cycle,
  now = Date.now(),
): StrengthProgress | null {
  const own = logs.filter((log) => log.day === day && log.session === session);
  if (!isStrength(session) || own.length === 0) return null;
  const sets = own.flatMap((log) => log.sets);
  // Sets filled in afterwards have no time.
  const lastSet = Math.max(0, ...sets.map(({ at }) => (at ? Date.parse(at) : 0)));
  const program = mainPrescriptions(session, cycle);
  const open = program.filter((item) => !own.some((log) => exerciseChoices(item).includes(log.exercise)));
  return { lifts: own.length, sets: sets.length, planned: program.length, left: now - lastSet < SESSION_OVER ? open.length : 0 };
}

/** Null when nothing was recorded. */
export function sessionResult(
  { day, session }: { day: string; session: Session },
  logs: readonly ExerciseSetLog[],
  activities: readonly RecordedActivity[],
): SessionResult | null {
  if (isStrength(session)) {
    const lifts = logs
      .filter((log) => log.day === day && log.session === session)
      .sort((a, b) => programOrder(session, a.exercise) - programOrder(session, b.exercise))
      .map(({ exercise, sets }) => ({
        exercise,
        held: LOADS[exercise].kind === "hold",
        perSide: countsPerSide(LOADS[exercise]),
        sets: sets.map(({ kg, amount }) => ({ kg, amount })),
      }));
    return lifts.length > 0 ? { kind: "lifts", lifts } : null;
  }
  if (!isCardioSession(session)) return null;
  const activity = activities.find((candidate) => candidate.day === day && candidate.session === session);
  return activity ? { kind: "activity", stats: activityStats(activity) } : null;
}
