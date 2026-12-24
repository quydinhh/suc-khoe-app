import type { ExerciseSetLog } from "./coach";
import type { ExerciseId } from "./exercises";
import { countsPerSide, LOADS } from "./loads";
import { estimatedMax, topWeight } from "./progression";

/** One exercise over time, oldest first. */
export type LiftHistory = {
  exercise: ExerciseId;
  logs: ExerciseSetLog[];
  /** One number per comparable log, all on the same basis. */
  trend: { day: string; value: number }[];
  /** Estimated one-rep maximum, else the heaviest weight, else the longest set. */
  basis: "max" | "weight" | "amount";
};

/** Groups logs (newest first) by exercise, most recently trained first. Pure. */
export function liftHistories(logs: readonly ExerciseSetLog[]): LiftHistory[] {
  const groups = new Map<ExerciseId, ExerciseSetLog[]>();
  for (const log of logs) groups.set(log.exercise, [log, ...(groups.get(log.exercise) ?? [])]);

  return [...groups].map(([exercise, own]) => {
    const trendOf = (read: (log: ExerciseSetLog) => number | null) =>
      own.flatMap((log) => {
        const value = read(log);
        return value !== null && value > 0 ? [{ day: log.day, value }] : [];
      });
    // A weight alone would hide a set that got longer, so the estimated maximum comes first. A day of
    // long sets has none and is left out, rather than changing the yardstick of all the others.
    // The plates on one side are no basis for that estimate.
    // Reps left count only when every day has them, or a day without would look weaker.
    const complete = own.every((log) => log.rir !== null);
    const maxima = countsPerSide(LOADS[exercise]) ? [] : trendOf((log) => estimatedMax(log.sets, complete ? log.rir : null));
    if (maxima.length >= Math.min(2, own.length)) return { exercise, logs: own, basis: "max", trend: maxima };
    const weights = trendOf((log) => topWeight(log.sets));
    if (weights.length === own.length) return { exercise, logs: own, basis: "weight", trend: weights };
    return { exercise, logs: own, basis: "amount", trend: trendOf((log) => Math.max(...log.sets.map((set) => set.amount))) };
  });
}
