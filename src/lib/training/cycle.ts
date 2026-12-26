import { addDays, daysBetween, weekStart } from "@/lib/dates";

/**
 * Four weeks of building up, then a light one. A deload belongs in every
 * mesocycle and mainly cuts volume (Bell et al. 2023, expert consensus). How
 * many weeks come before it is coaching practice, not a measured optimum.
 */
export const CYCLE_WEEKS = 5;
/** After a break this long the first cycle starts over. */
const BREAK_DAYS = 21;

/**
 * What the main lifts look like in each cycle, as a change to the owner's own
 * program. Varying the rep range builds more maximal strength than keeping it
 * the same (Moesgaard et al. 2022).
 */
const STAGES = [
  { name: "Nền tảng", sets: 0, reps: 0, rest: 0 },
  { name: "Sức mạnh", sets: 1, reps: -2, rest: 60 },
  { name: "Khối lượng", sets: 0, reps: 2, rest: 0 },
] as const;

export type Stage = (typeof STAGES)[number];

/** Where a day stands in the training plan. */
export type Cycle = {
  /** The Monday the first cycle started on. */
  anchor: string;
  /** 1 for the first cycle. */
  number: number;
  /** 1 to `CYCLE_WEEKS`. */
  week: number;
  /** The last week of a cycle, for recovery. */
  light: boolean;
  /** The Monday this cycle started on. */
  start: string;
};

/** The Monday training started on, counted from the last long break. `trained` holds days with training, oldest first. */
export function cycleAnchor(trained: readonly string[], today: string): string {
  let start = today;
  let previous: string | null = null;
  for (const day of [...trained.filter((day) => day < today), today]) {
    if (previous === null || daysBetween(previous, day) > BREAK_DAYS) start = day;
    previous = day;
  }
  return weekStart(start);
}

/**
 * The stored start of training, which only a long break moves. Working it out
 * from all training again would shift the weeks whenever an old session is
 * filled in or deleted. `last` is the latest day with training before `today`.
 */
export function keepAnchor(stored: string, last: string | null, today: string): string {
  return last !== null && daysBetween(last, today) <= BREAK_DAYS ? stored : weekStart(today);
}

export function cycleOn(day: string, anchor: string): Cycle {
  const weeks = Math.max(0, daysBetween(anchor, weekStart(day)) / 7);
  const finished = Math.floor(weeks / CYCLE_WEEKS);
  const week = (weeks % CYCLE_WEEKS) + 1;
  return { anchor, number: finished + 1, week, light: week === CYCLE_WEEKS, start: addDays(anchor, finished * CYCLE_WEEKS * 7) };
}

export function stageOf({ number }: Pick<Cycle, "number">): Stage {
  return STAGES[(number - 1) % STAGES.length];
}

/** Light weeks are easy on purpose, so what was done in them says nothing about progress. */
export function isLightDay(day: string, { anchor }: Cycle): boolean {
  return cycleOn(day, anchor).light;
}

/** The first week of cycle `number`, counted from the same start of training. */
export function cycleNumbered(number: number, { anchor }: Pick<Cycle, "anchor">): Cycle {
  return cycleOn(addDays(anchor, (number - 1) * CYCLE_WEEKS * 7), anchor);
}

/** The last cycle whose building weeks are over, or null during the first ones. */
export function lastBuilt(cycle: Cycle): Cycle | null {
  const number = cycle.light ? cycle.number : cycle.number - 1;
  return number > 0 ? cycleNumbered(number, cycle) : null;
}

/** The first and last day of the weeks that build up. The light one is easy on purpose and would only blur the result. */
export function buildingDays({ start }: Pick<Cycle, "start">): [from: string, to: string] {
  return [start, addDays(start, (CYCLE_WEEKS - 1) * 7 - 1)];
}

/** The first week of the next cycle. */
export function nextCycle({ anchor, start }: Cycle): Cycle {
  return cycleOn(addDays(start, CYCLE_WEEKS * 7), anchor);
}
