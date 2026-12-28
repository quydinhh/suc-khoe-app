/** How far one main lift of the open workout is. */
export type LiftProgress = {
  /** Its place in the guide. */
  order: number;
  name: string;
  /** Every set is ticked off. */
  done: boolean;
  /** Its question about the last set is still open. */
  asks: boolean;
  /** When its latest set was ticked off. */
  lastSetAt: string | null;
};

/** The lift to go on with after the one at `order`: the next with sets left, or else one that was skipped, or whose question was. */
export function liftAfter<Lift extends LiftProgress>(lifts: readonly Lift[], order: number): Lift | null {
  const left = lifts.filter((lift) => !lift.done && lift.order !== order).sort((a, b) => a.order - b.order);
  return left.find((lift) => lift.order > order) ?? left[0] ?? lifts.find((lift) => lift.asks && lift.order !== order) ?? null;
}

/** The lift an open workout is at: where it was left, the next one once that is finished, or the last one after all of them. Null before the first set. */
export function liftInProgress<Lift extends LiftProgress>(lifts: readonly Lift[]): Lift | null {
  const started = lifts.filter((lift) => lift.lastSetAt !== null);
  if (started.length === 0) return null;
  const latest = started.reduce((a, b) => (b.lastSetAt! > a.lastSetAt! ? b : a));
  return (latest.done && !latest.asks ? liftAfter(lifts, latest.order) : null) ?? latest;
}
