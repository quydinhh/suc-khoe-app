import type { ActivityMetrics, CardioSession } from "@/lib/activity-form";
import { displayNumber, isCardioSession } from "@/lib/activity-form";
import { isStrength, type Session } from "@/lib/plan/sessions";
import type { ExerciseSetLog } from "./coach";
import { EXERCISES } from "./exercises";
import { mainPrescriptions } from "./guides";
import { LOADS } from "./loads";
import { exerciseChoices } from "./next";
import { formatSets } from "./progression";

/** What a day's session came to, one line per exercise or one line for a match or run. */
export type ResultLine = { label: string | null; value: string };

type RecordedActivity = ActivityMetrics & { day: string; session: CardioSession };

export function formatLog(log: ExerciseSetLog): string {
  return formatSets(log.sets, LOADS[log.exercise].kind === "hold" ? "seconds" : undefined);
}

/** "6,5 km · 70 phút · nhịp tim 160" */
export function formatActivity({ distanceKm, durationMinutes, avgHr, calories }: ActivityMetrics): string {
  return [
    distanceKm === null ? null : `${displayNumber(Math.round(distanceKm * 10) / 10)} km`,
    durationMinutes === null ? null : `${durationMinutes} phút`,
    avgHr === null ? null : `nhịp tim ${avgHr}`,
    calories === null ? null : `${displayNumber(calories)} kcal`,
  ]
    .filter((part) => part !== null)
    .slice(0, 3)
    .join(" · ");
}

/** Position of an exercise in the session's program; alternatives share their lift's place and extras come last. */
function programOrder(session: Session, exercise: ExerciseSetLog["exercise"]): number {
  const index = mainPrescriptions(session).findIndex((item) => exerciseChoices(item).includes(exercise));
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

export function resultLines(
  { day, session }: { day: string; session: Session },
  logs: readonly ExerciseSetLog[],
  activities: readonly RecordedActivity[],
): ResultLine[] {
  if (isStrength(session)) {
    return logs
      .filter((log) => log.day === day && log.session === session)
      .sort((a, b) => programOrder(session, a.exercise) - programOrder(session, b.exercise))
      .map((log) => ({ label: EXERCISES[log.exercise].name, value: formatLog(log) }));
  }
  if (!isCardioSession(session)) return [];
  const activity = activities.find((candidate) => candidate.day === day && candidate.session === session);
  const value = activity ? formatActivity(activity) : "";
  return activity ? [{ label: null, value: value || "Đã lưu số liệu" }] : [];
}
