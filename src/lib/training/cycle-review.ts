import { weekStats, type CoachDay, type ExerciseSetLog } from "./coach";
import { matchDistances, type Workout } from "./conditioning";
import { buildingDays, nextCycle, type Cycle } from "./cycle";
import { EXERCISES, type ExerciseId } from "./exercises";
import { formatTarget, mainPrescriptions } from "./guides";
import { LOADS, totalWeight } from "./loads";
import { withoutTiredDays } from "./next";
import { epley, topWeight, workingSets, type SetLog } from "./progression";

/** The weight of a day and the reps every set at it reached. */
export type Lifted = { kg: number; reps: number };
export type LiftChange = { exercise: ExerciseId; from: Lifted; to: Lifted };
export type Lifts = { gained: LiftChange[]; stuck: LiftChange[] };

/** Fewer sessions of a lift than this do not show that it is stuck: filling the rep range takes a few. */
const STUCK_AFTER = 3;

/** The big lifts of both strength sessions, the ones that get new targets every cycle. */
const mainLifts = (cycle: Cycle) => (["strength_a", "strength_b"] as const).flatMap((session) => mainPrescriptions(session, cycle)).filter((item) => item.main);
const lifted = ({ sets }: SetLog): Lifted => ({ kg: topWeight(sets) ?? 0, reps: Math.min(...workingSets(sets).map((set) => set.amount)) });
const strength = ({ kg, reps }: Lifted, exercise: ExerciseId) => totalWeight(kg, LOADS[exercise]) * epley(reps);

/**
 * What the lifts with a weight did over some weeks: `logs` are those weeks,
 * newest first. From the first day to the better one of the last two, since a
 * single bad day at the end is no result. Most gained first, main lifts first
 * among the stuck ones.
 */
export function reviewLifts(logs: readonly ExerciseSetLog[], tired: ReadonlySet<string>, cycle: Cycle): Lifts {
  const main = new Set(mainLifts(cycle).map((item) => item.exercise));
  const lifts = [...new Set(logs.map((log) => log.exercise))].flatMap((exercise) => {
    const days = withoutTiredDays(logs.filter((log) => log.exercise === exercise && topWeight(log.sets) !== null), tired).map(lifted);
    if (LOADS[exercise].kind !== "weight" || days.length < 2) return [];
    const from = days[days.length - 1];
    const to = days.slice(0, Math.min(2, days.length - 1)).reduce((best, next) => (strength(next, exercise) > strength(best, exercise) ? next : best));
    return [{ exercise, from, to, sessions: days.length, gain: strength(to, exercise) / strength(from, exercise) - 1 }];
  });
  const change = ({ exercise, from, to }: LiftChange): LiftChange => ({ exercise, from, to });
  return {
    gained: lifts.filter(({ from, to, gain }) => gain > 0 && to.kg >= from.kg).sort((a, b) => b.gain - a.gain).map(change),
    stuck: lifts
      .filter(({ gain, sessions }) => gain <= 0 && sessions >= STUCK_AFTER)
      .sort((a, b) => Number(main.has(b.exercise)) - Number(main.has(a.exercise)))
      .map(change),
  };
}

/** An average, and what it changed by since the cycle before: 0 while that is lost in the ups and downs, null without enough to tell. */
export type Average = { value: number; count: number; change: number | null };

/** How many standard errors apart two averages have to be, as for the trends. */
const CLEAR = 3;

export function compareAverages(now: readonly number[], before: readonly number[], least: number): Average | null {
  if (now.length < least) return null;
  const [mean, error] = meanOf(now);
  if (before.length < least) return { value: mean, count: now.length, change: null };
  const [earlier, earlierError] = meanOf(before);
  const change = mean - earlier;
  return { value: mean, count: now.length, change: Math.abs(change) > CLEAR * Math.hypot(error, earlierError) ? change : 0 };
}

function meanOf(values: readonly number[]): [mean: number, standardError: number] {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, values.length - 1);
  return [mean, Math.sqrt(variance / values.length)];
}

/** What was recorded in the building weeks of a cycle, newest first. */
export type CycleRecords = {
  workouts: readonly Workout[];
  /** Minutes asleep per night. */
  nights: readonly number[];
};

export type CycleReview = {
  cycle: Cycle;
  from: string;
  to: string;
  sessions: { done: number; planned: number };
  lifts: Lifts;
  /** In km/h, of the runs in place of a match. */
  topSpeed: { value: number; change: number | null } | null;
  /** Metres covered in a minute of a match. */
  matchPace: Average | null;
  sleep: Average | null;
  /** The one thing to look after in the next cycle, null when nothing stands out. */
  focus: string | null;
};

/** With fewer runs the fastest one depends on which kinds they were. */
const LEAST_RUNS = 3;
const LEAST_MATCHES = 4;
const LEAST_NIGHTS = 14;
/** Below this share of the planned sessions, coming more often matters more than anything done in them. */
const ENOUGH_DONE = 0.75;
/** Adults need at least this much sleep (Watson et al. 2015). */
const SLEEP_GOAL = 7 * 60;

/** `days`, `logs` and `now` cover the building weeks of `cycle`, `before` those of the cycle before it. Pure. */
export function reviewCycle({
  cycle,
  days,
  logs,
  tired,
  now,
  before,
}: {
  cycle: Cycle;
  days: readonly CoachDay[];
  logs: readonly ExerciseSetLog[];
  tired: ReadonlySet<string>;
  now: CycleRecords;
  before: CycleRecords;
}): CycleReview {
  const [from, to] = buildingDays(cycle);
  const { done, planned } = weekStats(days, logs, now.workouts);
  const lifts = reviewLifts(logs, tired, cycle);
  const sleep = compareAverages(now.nights, before.nights, LEAST_NIGHTS);
  const paces = ({ workouts }: CycleRecords) => matchDistances(workouts).map(({ value }) => value);
  const [speed, earlier] = [fastest(now.workouts), fastest(before.workouts)];
  return {
    cycle,
    from,
    to,
    sessions: { done, planned },
    lifts,
    topSpeed: speed === null ? null : { value: speed, change: earlier === null ? null : speed - earlier },
    matchPace: compareAverages(paces(now), paces(before), LEAST_MATCHES),
    sleep,
    focus: focusOf(),
  };

  function focusOf(): string | null {
    if (planned > 0 && done < planned * ENOUGH_DONE) return "Chu kỳ sau: đi đủ buổi trước, rồi mới tính tăng tạ.";
    if (sleep !== null && sleep.value < SLEEP_GOAL) return "Chu kỳ sau: ngủ từ 7 giờ mỗi đêm.";
    const [stuck] = lifts.stuck;
    const next = mainLifts(nextCycle(cycle)).find((item) => item.exercise === stuck?.exercise);
    return next ? `Chu kỳ sau: ${EXERCISES[next.exercise].name} đổi sang ${formatTarget(next.target).replaceAll(" ", "\u00a0")}.` : null;
  }
}

function fastest(workouts: readonly Workout[]): number | null {
  const speeds = workouts.flatMap(({ session, topSpeed }) => (session === "match_sim" && topSpeed !== null ? [topSpeed] : []));
  return speeds.length < LEAST_RUNS ? null : Math.max(...speeds);
}
