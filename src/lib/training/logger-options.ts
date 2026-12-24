import type { Session } from "@/lib/plan/sessions";
import type { ExerciseSetLog } from "./coach";
import { EXERCISES, type ExerciseId } from "./exercises";
import { GUIDES, toRange, type Prescription } from "./guides";
import { LOADS, type Load } from "./loads";
import { exerciseChoices, formatSuggestion, suggestFor, usualChoice, type SuggestionContext } from "./next";
import { formatSets, mainSetsOnly, type LoggedSet } from "./progression";

/** One exercise that can be logged for a prescription: its own or an alternative. */
export type LoggerOption = {
  id: ExerciseId;
  name: string;
  load: Load;
  /** "60 kg (mỗi bên 20 kg), 3 hiệp × 6 lần" */
  suggested: string;
  reason: string;
  sets: number;
  kg: number | null;
  amount: number;
  last: string | null;
  /** The heaviest main set of last time. */
  lastKg: number | null;
  /** Warm-up sets were logged last time, so they are proposed again. */
  warmsUp: boolean;
  saved: { sets: readonly LoggedSet[]; rir: number | null } | null;
};

export type LoggerSetup = {
  options: LoggerOption[];
  initial: ExerciseId;
  /** Shortest and longest rest in seconds. */
  rest: readonly [number, number];
};

const DEFAULT_REST = 60;

/** `history` includes warm-up sets here. */
export type LoggerContext = SuggestionContext & {
  history: readonly ExerciseSetLog[];
  /** What is already saved for the day. */
  logged: readonly ExerciseSetLog[];
};

/** Everything the set table of one prescription needs. Pure. */
export function loggerSetup(item: Prescription, { history, logged, ...rest }: LoggerContext): LoggerSetup {
  const main = mainSetsOnly(history);
  const context = { ...rest, history: main };
  const options = exerciseChoices(item).map((id): LoggerOption => {
    const suggestion = suggestFor(item, id, context);
    const last = main.find((log) => log.exercise === id);
    const saved = logged.find((log) => log.exercise === id);
    const load = LOADS[id];
    return {
      id,
      name: EXERCISES[id].name,
      load,
      suggested: formatSuggestion(suggestion, id),
      reason: suggestion.reason,
      sets: suggestion.sets,
      kg: suggestion.kg,
      amount: suggestion.amount,
      last: last ? formatSets(last.sets, load) : null,
      lastKg: last ? last.sets.reduce<number | null>((heaviest, { kg }) => (kg !== null && (heaviest === null || kg > heaviest) ? kg : heaviest), null) : null,
      warmsUp: history.find((log) => log.exercise === id)?.sets.some((set) => set.warmup) ?? false,
      saved: saved ? { sets: saved.sets, rir: saved.rir } : null,
    };
  });
  const started = options.find((option) => option.saved)?.id;
  const [shortest, longest] = toRange(item.rest ?? DEFAULT_REST);
  return { options, initial: started ?? usualChoice(item, context), rest: [shortest, longest] };
}

/** Every exercise a session's guide can log, extras and alternatives included. */
export function loggableExercises(session: Session): ExerciseId[] {
  const items = GUIDES[session].blocks.flatMap((block) => (block.kind === "exercises" ? block.items : []));
  return [...new Set(items.flatMap(exerciseChoices))];
}
