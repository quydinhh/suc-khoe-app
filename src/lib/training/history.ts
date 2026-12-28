import type { ActivityMetrics, CardioSession } from "@/lib/activity-form";
import { displayNumber } from "@/lib/activity-form";
import { weekStart } from "@/lib/dates";
import type { Session } from "@/lib/plan/sessions";
import type { ExerciseSetLog } from "./coach";
import { LOADS } from "./loads";
import { tonnage } from "./progression";
import { recordedOn } from "./results";

type RecordedActivity = ActivityMetrics & { day: string; session: CardioSession };

/** A session that was done, with the two numbers that say most about it. None when it was only ticked off. */
export type PastSession = { day: string; session: Session; numbers: string[] };
export type PastWeek = { monday: string; sessions: PastSession[] };

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });

function liftNumbers(logs: readonly ExerciseSetLog[]): string[] {
  const kg = logs.reduce((sum, log) => sum + tonnage(log.sets, LOADS[log.exercise]), 0);
  const sets = logs.reduce((sum, log) => sum + log.sets.length, 0);
  return [...(kg > 0 ? [`${number.format(kg)} kg`] : []), `${sets} hiệp`];
}

function activityNumbers({ durationMinutes, distanceKm, avgHr }: ActivityMetrics): string[] {
  return [durationMinutes === null ? [] : `${durationMinutes} phút`, avgHr === null ? [] : `${avgHr} bpm`, distanceKm === null ? [] : `${displayNumber(distanceKm)} km`].flat().slice(0, 2);
}

/** Everything the owner did, newest first and week by week: what the plan has as done and what was recorded beside it. */
export function pastWeeks(plan: readonly { day: string; session: Session; done: boolean }[], logs: readonly ExerciseSetLog[], activities: readonly RecordedActivity[]): PastWeek[] {
  const done = plan.filter((row) => row.done && row.session !== "rest");
  const days = [...new Set([...done, ...logs, ...activities].map(({ day }) => day))].sort().reverse();
  const weeks = new Map<string, PastSession[]>();
  for (const day of days) {
    const planned = done.filter((row) => row.day === day).map(({ session }) => session);
    const sessions = [...new Set([...planned, ...recordedOn(day, logs, activities)])].map((session) => {
      const activity = activities.find((row) => row.day === day && row.session === session);
      const lifts = logs.filter((log) => log.day === day && log.session === session);
      return { day, session, numbers: activity ? activityNumbers(activity) : lifts.length > 0 ? liftNumbers(lifts) : [] };
    });
    const monday = weekStart(day);
    weeks.set(monday, [...(weeks.get(monday) ?? []), ...sessions]);
  }
  return [...weeks].map(([monday, sessions]) => ({ monday, sessions }));
}
