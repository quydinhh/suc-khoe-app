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
  /** A match or hard run was done on top of the locked session. */
  intenseToo?: boolean;
  /** The owner wants to train on this day, so rest is not an option. */
  train?: boolean;
};

export type PlanInput = {
  /** Whole weeks, Monday first. The later ones keep the first from ending in a way that spoils them. */
  days: readonly PlanDayInput[];
  coachDayMode: CoachDayMode;
  /** What was done on the days before, the last one a Sunday. Empty when nothing is known. */
  before: readonly Session[];
};

export type PlanNote =
  | { code: "missing_strength_a" | "missing_strength_b" | "missing_zone2" | "no_rest_day" }
  | { code: "few_high_intensity"; count: number }
  | { code: "strength_before_match" | "back_to_back_high_intensity"; day: number };

/** Week targets: both strength sessions, two high-intensity sessions, one Zone 2. */
const HIGH_INTENSITY_TARGET = 2;

/**
 * The owner's usual week, Monday first. The planner stays as close to it as
 * the days allow, so a week with nothing special comes out exactly like this.
 * The two strength sessions take turns, so either can fall on a Monday.
 */
const TEMPLATE = ["strength", "hi", "rest", "hi", "strength", "zone2", "rest"] as const;

const COST = {
  missingStrength: 100,
  /** On top of the two missing sessions: one a week still holds the strength built so far. */
  noStrengthAtAll: 60,
  /** Instead of `missingStrength` when one was done on the Sunday before, too late for this Monday. */
  strengthOnSundayBefore: 60,
  missingHighIntensity: 60,
  missingZone2: 25,
  noRestDay: 70,
  tooManyHardDays: 110,
  backToBackHighIntensity: 40,
  repeatedStrength: 80,
  shortStrengthGap: 8,
  /** Each day past LONG_STRENGTH_GAP costs this times 1, 3, 5 and so on, up to MAX_DAYS_TOO_MANY days. */
  longStrengthGap: 2,
  longHardStreak: 90,
  /** A third hard day in a row. */
  hardStreak: 35,
  strengthBeforeMatch: 60,
  /** On top of `backToBackHighIntensity`: a match needs fresh legs more than a run does. */
  runBeforeMatch: 60,
  strengthBetweenMatches: 45,
  strengthBeforeRun: 6,
  strengthAfterHighIntensity: 6,
  strengthBFirst: 20,
  offTemplate: 8,
} as const;

/** Days from one strength session to the next: two is enough, three or four is best. */
const SHORT_STRENGTH_GAP = 2;
const LONG_STRENGTH_GAP = 4;
const MAX_DAYS_TOO_MANY = 5;

/** More hard days in a row than this cost extra, and so do more of them in one week. */
const MAX_HARD_STREAK = 3;
const MAX_HARD_DAYS = 5;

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

function templateSlot(session: Session): string {
  if (isHighIntensity(session)) return "hi";
  return isStrength(session) ? "strength" : session;
}

function isHard(session: Session): boolean {
  return isStrength(session) || isHighIntensity(session);
}

/** How a session came into the week. The rules only reject what the planner itself placed. */
type Placed = "no" | "forced" | "planned";

type WeekSoFar = {
  strength_a: Placed;
  strength_b: Placed;
  zone2: Placed;
  run: Placed;
  highIntensity: number;
  hard: number;
  rested: boolean;
  /** The Sunday before was a strength day. */
  afterStrength: boolean;
};

function newWeek(sunday: Session | null): WeekSoFar {
  const afterStrength = sunday !== null && isStrength(sunday);
  return { strength_a: "no", strength_b: "no", zone2: "no", run: "no", highIntensity: 0, hard: 0, rested: false, afterStrength };
}

/** The cheapest way found to reach a day, with all that still matters for the days after it. */
type State = {
  cost: number;
  /** The latest strength session; `day` counts from the first planned day, so it can be negative. */
  strength: { session: Session; day: number } | null;
  previous: Session | null;
  previousForced: boolean;
  beforePrevious: Session | null;
  /** Hard days in a row up to now. */
  hardStreak: number;
  week: WeekSoFar;
  path: { session: Session; earlier: State["path"] } | null;
};

function startFrom(before: readonly Session[]): State {
  const strength = before.findLastIndex(isStrength);
  const easy = before.findLastIndex((session) => !isHard(session));
  return {
    cost: 0,
    strength: strength < 0 ? null : { session: before[strength], day: strength - before.length },
    previous: before.at(-1) ?? null,
    previousForced: true,
    beforePrevious: before.at(-2) ?? null,
    hardStreak: before.length - 1 - easy,
    week: newWeek(before.at(-1) ?? null),
    path: null,
  };
}

/** States with the same key have the same future, so only the cheapest of them is worth keeping. */
function keyOf({ strength, previous, previousForced, beforePrevious, hardStreak, week }: State): string {
  const afterStrength = previous !== null && isStrength(previous);
  return [
    strength?.session,
    strength?.day,
    previous,
    afterStrength && previousForced,
    afterStrength && beforePrevious === "football",
    Math.min(hardStreak, MAX_HARD_STREAK),
    week.strength_a,
    week.strength_b,
    week.zone2,
    week.run,
    Math.min(week.highIntensity, HIGH_INTENSITY_TARGET + 1),
    Math.min(week.hard, MAX_HARD_DAYS),
    week.rested,
    week.afterStrength,
  ].join();
}

/**
 * Adds one day, or returns null when it breaks a rule the planner never bends:
 * a session twice in a week, strength on neighbouring days, or a run on top of
 * enough matches.
 */
function addDay(state: State, day: number, session: Session, forced: boolean, intenseToo = false): State | null {
  const { previous } = state;
  const how: Placed = forced ? "forced" : "planned";
  const week = { ...state.week };
  let cost = state.cost;
  let strength = state.strength;

  if (session === "strength_a" || session === "strength_b" || session === "zone2") {
    if (week[session] === "planned" || (week[session] === "forced" && !forced)) return null;
    week[session] = how;
  }
  if (session === "match_sim" && week.run !== "planned") week.run = how;
  if (isHighIntensity(session) || intenseToo) week.highIntensity++;
  if (week.highIntensity > HIGH_INTENSITY_TARGET && week.run === "planned") return null;
  if (session === "rest") week.rested = true;
  if (!forced && templateSlot(session) !== TEMPLATE[day % DAYS_IN_WEEK]) cost += COST.offTemplate;

  if (strength) {
    // Charged as the days pass, not on the session that ends the gap: otherwise
    // never lifting again would be the cheapest way out of a long holiday.
    const tooMany = Math.min(day - strength.day - LONG_STRENGTH_GAP, MAX_DAYS_TOO_MANY);
    if (tooMany > 0) cost += (2 * tooMany - 1) * COST.longStrengthGap;
  }
  if (isStrength(session)) {
    if (previous && isStrength(previous) && !(forced && state.previousForced)) return null;
    if (previous && isHighIntensity(previous)) cost += COST.strengthAfterHighIntensity;
    if (strength) {
      if (session === strength.session) cost += COST.repeatedStrength;
      if (day - strength.day <= SHORT_STRENGTH_GAP) cost += COST.shortStrengthGap;
    } else if (session === "strength_b") {
      cost += COST.strengthBFirst;
    }
    strength = { session, day };
  }
  if (isHighIntensity(session) && previous && isStrength(previous)) {
    // Fresh legs matter more in a match than in the run that stands in for one.
    cost += session === "football" ? COST.strengthBeforeMatch : COST.strengthBeforeRun;
    if (session === "football" && state.beforePrevious === "football") cost += COST.strengthBetweenMatches;
  }
  if (isHighIntensity(session) && previous && isHighIntensity(previous)) cost += COST.backToBackHighIntensity;
  if (session === "football" && previous === "match_sim") cost += COST.runBeforeMatch;

  const hardStreak = isHard(session) ? state.hardStreak + 1 : 0;
  if (hardStreak > MAX_HARD_STREAK) cost += COST.longHardStreak;
  else if (hardStreak === MAX_HARD_STREAK && !forced) cost += COST.hardStreak;
  if (isHard(session) && ++week.hard > MAX_HARD_DAYS) cost += COST.tooManyHardDays;

  const endsWeek = day % DAYS_IN_WEEK === DAYS_IN_WEEK - 1;
  return {
    cost: endsWeek ? cost + shortfall(week) : cost,
    strength,
    previous: session,
    previousForced: forced,
    beforePrevious: previous,
    hardStreak,
    week: endsWeek ? newWeek(session) : week,
    path: { session, earlier: state.path },
  };
}

/** What a finished week costs for the training it lacks. */
function shortfall(week: WeekSoFar): number {
  const strength = Number(week.strength_a !== "no") + Number(week.strength_b !== "no");
  const missingOne = week.afterStrength ? COST.strengthOnSundayBefore : COST.missingStrength;
  return (
    (strength === 2 ? 0 : strength === 1 ? missingOne : missingOne + COST.missingStrength + COST.noStrengthAtAll) +
    Math.max(0, HIGH_INTENSITY_TARGET - week.highIntensity) * COST.missingHighIntensity +
    (week.zone2 === "no" ? COST.missingZone2 : 0) +
    (week.rested ? 0 : COST.noRestDay)
  );
}

/** What a finished week is missing or should watch out for. Strength on the Sunday before counts for this week too. */
export function weekNotes(sessions: readonly Session[], before: Session | null): PlanNote[] {
  const notes: PlanNote[] = [];
  if (!sessions.includes("strength_a") && before !== "strength_a") notes.push({ code: "missing_strength_a" });
  if (!sessions.includes("strength_b") && before !== "strength_b") notes.push({ code: "missing_strength_b" });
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
 * Lays out whole weeks. Goes through them day by day and keeps only the
 * cheapest way to reach each situation, which gives the cheapest plan overall.
 * Ties go to the first one found, so the same input always gives the same plan.
 */
export function planDays(input: PlanInput): Session[] {
  const sessions = cheapestPlan(input);
  // Resting on every open day breaks no rule, so there is always a plan.
  if (sessions === null) throw new Error("planDays found no valid plan");
  return sessions;
}

/** The session that fits best on a day the owner decides to train after all. */
export function trainingFor(input: PlanInput, index: number): Session {
  const days = input.days.map((day, i) => (i === index ? { ...day, football: false, busy: false, locked: null, train: true } : day));
  // Easy running is what is left when every other session is already in the week.
  return cheapestPlan({ ...input, days })?.[index] ?? "zone2";
}

function cheapestPlan({ days, coachDayMode, before }: PlanInput): Session[] | null {
  if (days.length === 0 || days.length % DAYS_IN_WEEK !== 0) {
    throw new Error(`planDays needs whole weeks, got ${days.length} days`);
  }

  let states = [startFrom(before)];
  days.forEach((day, index) => {
    const { options, forced } = choicesFor(day, coachDayMode);
    const reached = new Map<string, State>();
    for (const state of states) {
      for (const option of options) {
        const next = addDay(state, index, option, forced, day.intenseToo);
        if (!next) continue;
        const key = keyOf(next);
        const known = reached.get(key);
        if (!known || next.cost < known.cost) reached.set(key, next);
      }
    }
    states = [...reached.values()];
  });

  let best: State | null = null;
  for (const state of states) if (!best || state.cost < best.cost) best = state;
  if (!best) return null;
  const sessions: Session[] = [];
  for (let step = best.path; step; step = step.earlier) sessions.unshift(step.session);
  return sessions;
}
