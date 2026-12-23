import type { Cycle } from "./cycle";
import { EXERCISES } from "./exercises";
import { formatTarget, mainPrescriptions } from "./guides";

export type CycleChange = { was: string; now: string };

/** What the gym sessions of one cycle do differently from another, main lifts first. */
export function cycleChanges(from: Cycle, to: Cycle): CycleChange[] {
  // A light week halves the sets, which is no difference between cycles.
  const [before, after] = [from, to].map((cycle) =>
    (["strength_a", "strength_b"] as const).flatMap((session) => mainPrescriptions(session, { ...cycle, week: 1, light: false })),
  );
  const pairs = before.map((item, index) => ({ was: item, now: after[index] }));
  const lifts = pairs
    .filter(({ was }) => was.main)
    .map(({ was, now }) => ({ was: `${EXERCISES[was.exercise].name} ${formatTarget(was.target)}`, now: formatTarget(now.target) }));
  const swaps = pairs
    .filter(({ was, now }) => was.exercise !== now.exercise)
    .map(({ was, now }) => ({ was: EXERCISES[was.exercise].name, now: EXERCISES[now.exercise].name }));
  return [...lifts, ...swaps];
}
