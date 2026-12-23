import type { ExerciseSetLog } from "./coach";
import type { ExerciseId } from "./exercises";
import { estimatedMax, topWeight } from "./progression";

/** One exercise over time, oldest first. */
export type LiftHistory = {
  exercise: ExerciseId;
  logs: ExerciseSetLog[];
  /** One number per log for the trend: estimated one-rep maximum, else the best set. */
  trend: number[];
  unit: "kg" | "amount";
};

/** Groups logs (newest first) by exercise, most recently trained first. Pure. */
export function liftHistories(logs: readonly ExerciseSetLog[]): LiftHistory[] {
  const groups = new Map<ExerciseId, ExerciseSetLog[]>();
  for (const log of logs) groups.set(log.exercise, [log, ...(groups.get(log.exercise) ?? [])]);

  return [...groups].map(([exercise, own]) => {
    // A weight alone would hide a set that got longer, so the trend uses the estimated maximum where there is one.
    const maxima = own.map((log) => estimatedMax(log.sets) ?? topWeight(log.sets));
    const weighted = maxima.every((value) => value !== null && value > 0);
    return {
      exercise,
      logs: own,
      unit: weighted ? "kg" : "amount",
      trend: weighted ? maxima.map((value) => value ?? 0) : own.map((log) => Math.max(...log.sets.map((set) => set.amount))),
    };
  });
}
