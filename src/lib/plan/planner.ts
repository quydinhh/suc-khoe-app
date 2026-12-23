import { FREE_SESSIONS, isHighIntensity, isStrength, type CoachDayMode, type Session } from "./sessions";

export const DAYS_IN_WEEK = 7;

export type PlanDayInput = {
  /** A match is booked on this day. */
  football: boolean;
  /** The owner coaches a friend on this day. */
  coach: boolean;
  /** No training possible: the day becomes rest and its session moves elsewhere. */
  busy: boolean;
  /** A session the planner must keep: a past day, a finished session or a manual pick. */
  locked: Session | null;
  /** The owner wants to train on this day, so rest is not an option. */
  train?: boolean;
};

export type PlanInput = {
  /** Seven days, Monday first. */
  days: readonly PlanDayInput[];
  coachDayMode: CoachDayMode;
  /** What happened on the Sunday before this week, when known. */
  before: Session | null;
};

export type PlanNote =
  | { code: "missing_strength_a" | "missing_strength_b" | "missing_zone2" | "no_rest_day" }
  | { code: "few_high_intensity"; count: number }
  | { code: "strength_before_match" | "back_to_back_high_intensity"; day: number };

export type PlanResult = { sessions: Session[]; notes: PlanNote[] };

/** Week targets: both strength sessions, two high-intensity sessions, one Zone 2. */
const HIGH_INTENSITY_TARGET = 2;

/**
 * The owner's usual week, Monday first. The planner stays as close to it as
 * the week allows, so a week with nothing special comes out exactly like this.
 */
const TEMPLATE = ["strength_a", "hi", "rest", "hi", "strength_b", "zone2", "rest"] as const;

const COST = {
  missingStrength: 100,
  missingHighIntensity: 60,
  missingZone2: 25,
  noRestDay: 70,
  backToBackHighIntensity: 40,
  strengthAfterStrengthAcrossWeeks: 50,
  longHardStreak: 20,
  strengthABeforeHighIntensity: 15,
  strengthBBeforeHighIntensity: 10,
  strengthAfterHighIntensity: 6,
  strengthBBeforeA: 3,
  offTemplate: 12,
} as const;

/** More than this many hard days in a row costs extra. */
const MAX_HARD_STREAK = 3;

/** What a day may hold, and whether the planner is the one choosing it. */
function choicesFor(day: PlanDayInput, mode: CoachDayMode): { options: readonly Session[]; forced: boolean } {
  if (day.busy) return { options: ["rest"], forced: true };
  if (day.locked) return { options: [day.locked], forced: true };
  if (day.football) return { options: ["football"], forced: true };
  if (day.train) return { options: FREE_SESSIONS.filter((session) => session !== "rest"), forced: false };
  if (day.coach && mode === "none") return { options: ["rest"], forced: true };
  if (day.coach && mode === "light") return { options: ["zone2", "rest"], forced: false };
  return { options: FREE_SESSIONS, forced: false };
}

function templateSlot(session: Session): (typeof TEMPLATE)[number] {
  return isHighIntensity(session) ? "hi" : session;
}

function isHard(session: Session): boolean {
  return isStrength(session) || isHighIntensity(session);
}

/**
 * Cost of a full week, or null when it breaks a rule the planner never bends:
 * a repeated session, the two strength sessions on neighbouring days, or an
 * extra match-simulation run on top of enough matches. `forced[i]` marks days
 * the planner did not choose; rules only reject what the planner itself placed.
 */
function costOf(sessions: readonly Session[], forced: readonly boolean[], before: Session | null): number | null {
  let cost = 0;
  const dayOf = (target: Session) => sessions.indexOf(target);
  const count = (target: Session) => sessions.filter((s) => s === target).length;
  const placedByPlanner = (target: Session) => sessions.some((s, i) => s === target && !forced[i]);

  for (const target of ["strength_a", "strength_b", "zone2"] as const) {
    if (count(target) > 1 && placedByPlanner(target)) return null;
  }

  const a = dayOf("strength_a");
  const b = dayOf("strength_b");
  if (a >= 0 && b >= 0 && Math.abs(a - b) < 2 && !(forced[a] && forced[b])) return null;

  const highIntensity = sessions.filter(isHighIntensity).length;
  if (highIntensity > HIGH_INTENSITY_TARGET && placedByPlanner("match_sim")) return null;

  if (a < 0) cost += COST.missingStrength;
  if (b < 0) cost += COST.missingStrength;
  if (a >= 0 && b >= 0 && b < a) cost += COST.strengthBBeforeA;
  cost += Math.max(0, HIGH_INTENSITY_TARGET - highIntensity) * COST.missingHighIntensity;
  if (count("zone2") === 0) cost += COST.missingZone2;
  if (count("rest") === 0) cost += COST.noRestDay;

  let hardStreak = before && isHard(before) ? 1 : 0;
  for (let i = 0; i < sessions.length; i++) {
    const session = sessions[i];
    const previous = i === 0 ? before : sessions[i - 1];

    if (!forced[i] && templateSlot(session) !== TEMPLATE[i]) cost += COST.offTemplate;

    hardStreak = isHard(session) ? hardStreak + 1 : 0;
    if (hardStreak > MAX_HARD_STREAK) cost += COST.longHardStreak;

    if (!previous) continue;
    if (isHighIntensity(previous) && isHighIntensity(session)) cost += COST.backToBackHighIntensity;
    if (isHighIntensity(session) && previous === "strength_a") cost += COST.strengthABeforeHighIntensity;
    if (isHighIntensity(session) && previous === "strength_b") cost += COST.strengthBBeforeHighIntensity;
    if (isStrength(session) && isHighIntensity(previous)) cost += COST.strengthAfterHighIntensity;
    // Only reachable across the week boundary: inside a week it is rejected above.
    if (i === 0 && isStrength(session) && isStrength(previous)) cost += COST.strengthAfterStrengthAcrossWeeks;
  }

  return cost;
}

/** What a finished week is missing or should watch out for. */
export function weekNotes(sessions: readonly Session[], before: Session | null): PlanNote[] {
  const notes: PlanNote[] = [];
  if (!sessions.includes("strength_a")) notes.push({ code: "missing_strength_a" });
  if (!sessions.includes("strength_b")) notes.push({ code: "missing_strength_b" });
  const highIntensity = sessions.filter(isHighIntensity).length;
  if (highIntensity < HIGH_INTENSITY_TARGET) notes.push({ code: "few_high_intensity", count: highIntensity });
  if (!sessions.includes("zone2")) notes.push({ code: "missing_zone2" });
  if (!sessions.includes("rest")) notes.push({ code: "no_rest_day" });

  sessions.forEach((session, day) => {
    const previous = day === 0 ? before : sessions[day - 1];
    if (!previous || !isHighIntensity(session)) return;
    if (isStrength(previous) && day > 0) notes.push({ code: "strength_before_match", day: day - 1 });
    if (isHighIntensity(previous)) notes.push({ code: "back_to_back_high_intensity", day });
  });
  return notes;
}

/**
 * Lays out one week. Tries every combination for the days still open (at most
 * 5^7) and keeps the cheapest; ties go to the first one found, so the result
 * is the same every time for the same input.
 */
export function planWeek(input: PlanInput): PlanResult {
  const sessions = cheapestWeek(input);
  // Resting on every open day breaks no rule, so there is always a result.
  if (sessions === null) throw new Error("planWeek found no valid week");
  return { sessions, notes: weekNotes(sessions, input.before) };
}

/** The session that fits the week best on a day the owner decides to train after all. */
export function trainingFor(input: PlanInput, index: number): Session {
  const days = input.days.map((day, i) => (i === index ? { ...day, football: false, busy: false, locked: null, train: true } : day));
  // Easy running is what is left when every other session is already in the week.
  return cheapestWeek({ ...input, days })?.[index] ?? "zone2";
}

function cheapestWeek(input: PlanInput): Session[] | null {
  if (input.days.length !== DAYS_IN_WEEK) {
    throw new Error(`planWeek needs ${DAYS_IN_WEEK} days, got ${input.days.length}`);
  }

  const choices = input.days.map((day) => choicesFor(day, input.coachDayMode));
  const forced = choices.map((choice) => choice.forced);
  const current: Session[] = new Array<Session>(DAYS_IN_WEEK).fill("rest");
  const best: { sessions: Session[] | null; cost: number } = { sessions: null, cost: Infinity };

  const search = (day: number) => {
    if (day === DAYS_IN_WEEK) {
      const cost = costOf(current, forced, input.before);
      if (cost !== null && cost < best.cost) {
        best.sessions = [...current];
        best.cost = cost;
      }
      return;
    }
    for (const option of choices[day].options) {
      current[day] = option;
      search(day + 1);
    }
  };
  search(0);
  return best.sessions;
}
