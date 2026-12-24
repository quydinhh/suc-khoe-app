import type { ExerciseId } from "./exercises";

/**
 * What the weight of an exercise means and how it grows. `step` is the usual
 * jump in kilograms, `grain` the smallest one the equipment allows. A lift with
 * the standard 20 kg bar counts it in (`bar`). Other bars weigh anything from 7
 * to 20 kg, so those lifts count the plates on one side only (`perSide`).
 * `moves` is how often the logged weight is lifted for every counted rep: twice
 * with a dumbbell in each hand, four times when each leg does its own reps too.
 */
export type Load =
  | { kind: "weight"; hint: string; step: number; grain: number; bar?: number; perSide?: true; moves?: number }
  | { kind: "bodyweight" }
  | { kind: "hold" };

const barbell = (step: number): Load => ({ kind: "weight", hint: "cả đòn", step, grain: 2.5, bar: 20 });
const perSide = (step: number): Load => ({ kind: "weight", hint: "mỗi bên", step, grain: 1.25, perSide: true, moves: 2 });
const dumbbell = (step: number, moves = 2): Load => ({ kind: "weight", hint: "mỗi tay", step, grain: 1, moves });
const stack = (step: number, moves = 1): Load => ({ kind: "weight", hint: "cọc tạ", step, grain: 2.5, moves });
const plates = (step: number): Load => ({ kind: "weight", hint: "đĩa tạ", step, grain: 2.5 });
const bodyweight: Load = { kind: "bodyweight" };
const hold: Load = { kind: "hold" };

export const LOADS: Record<ExerciseId, Load> = {
  "back-squat": barbell(5),
  "front-squat": barbell(5),
  "leg-press": plates(10),
  "romanian-deadlift": barbell(5),
  "dumbbell-romanian-deadlift": dumbbell(2),
  "lying-leg-curl": stack(5),
  "bulgarian-split-squat": dumbbell(2, 4),
  "reverse-lunge": dumbbell(2, 4),
  "step-up": dumbbell(2, 4),
  "lateral-squat": bodyweight,
  "hip-thrust": perSide(2.5),
  "back-extension": bodyweight,
  "bench-press": perSide(1.25),
  "dumbbell-bench-press": dumbbell(2),
  "push-up": bodyweight,
  "dumbbell-shoulder-press": dumbbell(2),
  // One dumbbell, but each arm does the reps.
  "one-arm-shoulder-press": dumbbell(2),
  "triceps-pushdown": stack(2.5),
  "rope-pushdown": stack(2.5),
  "overhead-cable-triceps": stack(2.5),
  "lat-pulldown": stack(5),
  "close-grip-pulldown": stack(5),
  "pull-up": bodyweight,
  "seated-cable-row": stack(5),
  "t-bar-row": plates(5),
  "dumbbell-curl": dumbbell(1),
  "barbell-curl": perSide(1.25),
  "hammer-curl": dumbbell(1),
  "rope-hammer-curl": stack(2.5),
  plank: hold,
  "side-plank": hold,
  "ab-rollout": bodyweight,
  "bicycle-crunch": bodyweight,
  "copenhagen-plank": hold,
  "adductor-machine": stack(5),
  "cable-adduction": stack(2.5, 2),
  "standing-calf-raise": stack(5),
  "seated-calf-raise": plates(5),
};

export function countsPerSide(load: Load): boolean {
  return load.kind === "weight" && load.perSide === true;
}

/** A guess at a bar of unknown weight. Good enough to judge a jump in percent, never shown. */
const UNKNOWN_BAR = 10;

/** Everything that moves for a logged weight, and back. Rules in percent need it. */
export const totalWeight = (kg: number, load: Load) => (countsPerSide(load) ? kg * 2 + UNKNOWN_BAR : kg);
export const loggedWeight = (total: number, load: Load) => (countsPerSide(load) ? (total - UNKNOWN_BAR) / 2 : total);

/** Kilograms to put on each side of the bar, or null when that says nothing new. */
export function platesPerSide(kg: number | null, load: Load): number | null {
  if (countsPerSide(load)) return kg === 0 ? 0 : null;
  if (kg === null || load.kind !== "weight" || load.bar === undefined || kg < load.bar) return null;
  return (kg - load.bar) / 2;
}
