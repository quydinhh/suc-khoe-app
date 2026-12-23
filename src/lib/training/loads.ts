import type { ExerciseId } from "./exercises";

/**
 * What the weight of an exercise means and how it grows. `step` is the usual
 * jump in kilograms, `grain` the smallest one the equipment allows, `bar` the
 * weight of the empty bar where that is a standard one.
 */
export type Load =
  | { kind: "weight"; hint: string; step: number; grain: number; bar?: number }
  | { kind: "bodyweight" }
  | { kind: "hold" };

const barbell = (step: number): Load => ({ kind: "weight", hint: "tổng cả thanh đòn", step, grain: 2.5, bar: 20 });
const dumbbell = (step: number): Load => ({ kind: "weight", hint: "mỗi tay", step, grain: 1 });
const stack = (step: number): Load => ({ kind: "weight", hint: "số trên cọc tạ", step, grain: 2.5 });
const plates = (step: number): Load => ({ kind: "weight", hint: "tổng đĩa tạ", step, grain: 2.5 });
const bodyweight: Load = { kind: "bodyweight" };
const hold: Load = { kind: "hold" };

export const LOADS: Record<ExerciseId, Load> = {
  "back-squat": barbell(5),
  "front-squat": barbell(5),
  "leg-press": plates(10),
  "romanian-deadlift": barbell(5),
  "dumbbell-romanian-deadlift": dumbbell(2),
  "lying-leg-curl": stack(5),
  "bulgarian-split-squat": dumbbell(2),
  "reverse-lunge": dumbbell(2),
  "step-up": dumbbell(2),
  "lateral-squat": bodyweight,
  "hip-thrust": barbell(5),
  "back-extension": bodyweight,
  "bench-press": barbell(2.5),
  "dumbbell-bench-press": dumbbell(2),
  "push-up": bodyweight,
  "dumbbell-shoulder-press": dumbbell(2),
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
  // Curl bars weigh anything from 7 to 20 kg.
  "barbell-curl": { kind: "weight", hint: "tổng cả thanh đòn", step: 2.5, grain: 2.5 },
  "hammer-curl": dumbbell(1),
  "rope-hammer-curl": stack(2.5),
  plank: hold,
  "side-plank": hold,
  "ab-rollout": bodyweight,
  "bicycle-crunch": bodyweight,
  "copenhagen-plank": hold,
  "adductor-machine": stack(5),
  "cable-adduction": stack(2.5),
  "standing-calf-raise": stack(5),
  "seated-calf-raise": plates(5),
};

/** Kilograms to put on each side of the bar, or null when that says nothing. */
export function platesPerSide(kg: number | null, load: Load): number | null {
  if (kg === null || load.kind !== "weight" || load.bar === undefined || kg < load.bar) return null;
  return (kg - load.bar) / 2;
}
