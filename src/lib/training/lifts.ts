import type { ExerciseSetLog } from "./coach";
import type { ExerciseId } from "./exercises";
import { countsPerSide, LOADS } from "./loads";
import { estimatedMax, topWeight } from "./progression";

/** One exercise over time, oldest first. */
export type LiftHistory = {
  exercise: ExerciseId;
  logs: ExerciseSetLog[];
  /** One number per log for the trend, all on the same basis so they can be compared. */
  trend: number[];
  /** Estimated one-rep maximum, else the heaviest weight, else the longest set. */
  basis: "max" | "weight" | "amount";
};

/** Groups logs (newest first) by exercise, most recently trained first. Pure. */
export function liftHistories(logs: readonly ExerciseSetLog[]): LiftHistory[] {
  const groups = new Map<ExerciseId, ExerciseSetLog[]>();
  for (const log of logs) groups.set(log.exercise, [log, ...(groups.get(log.exercise) ?? [])]);

  return [...groups].map(([exercise, own]) => {
    // A weight alone would hide a set that got longer, so the trend uses the estimated maximum if every log has one.
    // The plates on one side are no basis for that estimate.
    const maxima = own.map((log) => (countsPerSide(LOADS[exercise]) ? null : estimatedMax(log.sets)));
    if (isWeights(maxima)) return { exercise, logs: own, basis: "max", trend: maxima };
    const weights = own.map((log) => topWeight(log.sets));
    if (isWeights(weights)) return { exercise, logs: own, basis: "weight", trend: weights };
    return { exercise, logs: own, basis: "amount", trend: own.map((log) => Math.max(...log.sets.map((set) => set.amount))) };
  });
}

function isWeights(values: (number | null)[]): values is number[] {
  return values.every((value) => value !== null && value > 0);
}
