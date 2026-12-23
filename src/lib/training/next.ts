import type { Session } from "@/lib/plan/sessions";
import type { ExerciseId } from "./exercises";
import { mainPrescriptions, type Prescription } from "./guides";
import { LOADS, platesPerSide } from "./loads";
import { formatKg, suggestNext, type SetLog, type Suggestion } from "./progression";
import type { AdviceLevel } from "./readiness";

type History = readonly (SetLog & { exercise: ExerciseId })[];

/** Every exercise a prescription can be done with: its own and the alternatives. */
export function exerciseChoices(item: Prescription): ExerciseId[] {
  return [item.exercise, ...(item.alternatives ?? []).map((alternative) => alternative.exercise)];
}

/** `history` holds days before `day`, newest first. */
export function suggestFor(item: Prescription, exercise: ExerciseId, history: History, day: string, level: AdviceLevel | null): Suggestion {
  // An alternative of another kind (a machine for a hold) cannot share the target, so it gets a plain one.
  const load = LOADS[exercise];
  const timed = item.target.unit === "seconds";
  const target =
    timed === (load.kind === "hold")
      ? item.target
      : timed
        ? { sets: item.target.sets, amount: [10, 12] as const }
        : { sets: item.target.sets, amount: [20, 30] as const, unit: "seconds" as const };
  return suggestNext({ target, load, history: history.filter((log) => log.exercise === exercise), day, level });
}

/** The variant done last time, or the prescribed exercise when it is new. */
export function usualChoice(item: Prescription, history: History): ExerciseId {
  const choices = exerciseChoices(item);
  return history.find((log) => choices.includes(log.exercise))?.exercise ?? item.exercise;
}

export type LiftTarget = { exercise: ExerciseId; suggestion: Suggestion };

/** What to load for the main lifts of a session. Lifts without a history are left out. */
export function liftTargets(session: Session, history: History, day: string, level: AdviceLevel | null): LiftTarget[] {
  return mainPrescriptions(session).flatMap((item) => {
    const exercise = usualChoice(item, history);
    const suggestion = suggestFor(item, exercise, history, day, level);
    return suggestion.kind === "first" ? [] : [{ exercise, suggestion }];
  });
}

/** "60 kg (mỗi bên 20 kg), 3 hiệp × 6 lần" */
export function formatSuggestion({ kg, sets, amount }: Suggestion, exercise: ExerciseId): string {
  const load = LOADS[exercise];
  const side = platesPerSide(kg, load);
  const weight = kg === null ? "" : `${formatKg(kg)}${side ? ` (mỗi bên ${formatKg(side)})` : ""}, `;
  return `${weight}${sets} hiệp × ${amount} ${load.kind === "hold" ? "giây" : "lần"}`;
}
