import { daysBetween, formatDayShortVi } from "@/lib/dates";
import type { Session } from "@/lib/plan/sessions";
import { isLightDay, type Cycle } from "./cycle";
import type { ExerciseId } from "./exercises";
import { mainPrescriptions, targetFor, type Prescription } from "./guides";
import { LOADS, platesPerSide } from "./loads";
import { formatKg, suggestNext, topWeight, type SetLog, type Suggestion } from "./progression";
import type { AdviceLevel } from "./readiness";

type History = readonly (SetLog & { exercise: ExerciseId })[];

/** Every exercise a prescription can be done with: its own and the alternatives. */
export function exerciseChoices(item: Prescription): ExerciseId[] {
  return [item.exercise, ...(item.alternatives ?? []).map((alternative) => alternative.exercise)];
}

export type SuggestionContext = {
  /** Days before `day`, newest first. */
  history: History;
  day: string;
  level: AdviceLevel | null;
  /** The cycle `day` falls in. */
  cycle: Cycle;
  /** Days on which the app itself asked for less. */
  tired?: ReadonlySet<string>;
  /** The last day before `day` with any lifting, when `history` covers only some exercises. */
  lastLift?: string | null;
};

/** Whether less was lifted than the time before: a lower weight, or fewer reps with the same one. */
function didLess(log: SetLog, before: SetLog): boolean {
  const difference = (topWeight(log.sets) ?? 0) - (topWeight(before.sets) ?? 0);
  const least = ({ sets }: SetLog) => Math.min(...sets.map((set) => set.amount));
  return difference < 0 || (difference === 0 && least(log) < least(before));
}

/** Newest first, without the tired days that fell short of the time before: less was the plan then, not a setback. */
export function withoutTiredDays<T extends SetLog>(logs: readonly T[], tired: ReadonlySet<string>): T[] {
  const kept: T[] = [];
  for (const log of [...logs].reverse()) {
    const before = kept.at(-1);
    if (!(before && tired.has(log.day) && didLess(log, before))) kept.push(log);
  }
  return kept.reverse();
}

export function suggestFor(item: Prescription, exercise: ExerciseId, { history, day, level, cycle, tired = new Set(), lastLift }: SuggestionContext): Suggestion {
  const logs = history.filter((log) => log.exercise === exercise);
  const building = logs.filter((log) => !isLightDay(log.day, cycle));
  const counted = building.length > 0 ? building : logs;
  const relevant = withoutTiredDays(counted, tired);
  const changed = item.main && relevant.length > 0 && relevant[0].day < cycle.start;
  const suggestion = suggestNext({
    target: targetFor(exercise, item.target),
    load: LOADS[exercise],
    history: relevant,
    day,
    level,
    phase: cycle.light ? "light" : changed ? "new" : null,
    away: logs.length > 0 ? { exercise: daysBetween(logs[0].day, day), lifting: daysBetween(lastLift ?? history[0].day, day) } : undefined,
  });
  if (counted.length === 0 || relevant[0] === counted[0]) return suggestion;
  return { ...suggestion, reason: `Không tính buổi ${formatDayShortVi(counted[0].day)} vì hôm đó bạn mệt. ${suggestion.reason}` };
}

/** The variant done last time, or the prescribed exercise when it is new. An exercise that takes turns starts fresh every cycle. */
export function usualChoice(item: Prescription, { history, cycle }: Pick<SuggestionContext, "history" | "cycle">): ExerciseId {
  const choices = exerciseChoices(item);
  return history.find((log) => choices.includes(log.exercise) && (!item.rotation || log.day >= cycle.start))?.exercise ?? item.exercise;
}

export type LiftTarget = { exercise: ExerciseId; suggestion: Suggestion };

/** What to load for the main lifts of a session. Lifts without a history are left out. */
export function liftTargets(session: Session, context: SuggestionContext): LiftTarget[] {
  return mainPrescriptions(session, context.cycle).flatMap((item) => {
    const exercise = usualChoice(item, context);
    const suggestion = suggestFor(item, exercise, context);
    return suggestion.kind === "first" ? [] : [{ exercise, suggestion }];
  });
}

/** "60 kg (mỗi bên 20 kg), 3 hiệp × 6 lần" */
export function formatSuggestion({ kg, sets, amount }: Suggestion, exercise: ExerciseId): string {
  const load = LOADS[exercise];
  const side = platesPerSide(kg, load);
  const weight = kg === null ? "" : `${formatKg(kg, load)}${side ? ` (mỗi bên ${formatKg(side)})` : ""}, `;
  return `${weight}${sets} hiệp × ${amount} ${load.kind === "hold" ? "giây" : "lần"}`;
}
