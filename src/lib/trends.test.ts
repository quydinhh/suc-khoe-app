import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import type { ActivityMetrics, CardioSession } from "./activity-form";
import { ACTIVITY_KEYS } from "./activity-form";
import type { Session } from "./plan/sessions";
import { weekStats, type ExerciseSetLog } from "./training/coach";
import { matchDistances, runSpeeds } from "./training/conditioning";
import {
  daysMissing,
  formatBeats,
  formatChange,
  formatMinutes,
  formatSessions,
  formatSinceNoon,
  measureTrend,
  minutesSinceNoon,
  sessionsPerWeek,
  sessionTrend,
  spreadOf,
  type Point,
} from "./trends";

// A Friday.
const TODAY = "2026-11-20";
/** `value(ago)` for each of the last `days` days, oldest first. */
const series = (days: number, value: (ago: number) => number | null): Point[] =>
  Array.from({ length: days }, (_, i) => days - 1 - i).flatMap((ago) => {
    const known = value(ago);
    return known === null ? [] : [{ day: addDays(TODAY, -ago), value: known }];
  });
/** Ups and downs that average out over four days. */
const wobble = (ago: number) => [6, -4, -6, 4][ago % 4];

describe("a measurement over time", () => {
  it("needs a week of mornings", () => {
    const six = series(6, () => 60);
    expect(measureTrend(six, TODAY, 4)).toBeNull();
    expect(daysMissing(six, TODAY, 4)).toBe(1);
    expect(daysMissing([], TODAY, 4)).toBe(7);
    expect(measureTrend(series(7, () => 60), TODAY, 4)).toMatchObject({ average: 60, change: null, count: 7 });
  });

  it("leaves mornings without a number out instead of counting them as zero", () => {
    const trend = measureTrend(series(28, (ago) => (ago % 2 === 0 ? 420 : null)), TODAY, 4);
    expect(trend).toMatchObject({ average: 420, change: 0, count: 14 });
    expect(trend?.line).toHaveLength(14);
  });

  it("calls only a direction that stands out from the ups and downs a change", () => {
    expect(measureTrend(series(28, (ago) => 60 + wobble(ago)), TODAY, 4)?.change).toBe(0);
    const falling = measureTrend(series(28, (ago) => 56 + ago * 0.5 + wobble(ago) / 3), TODAY, 4);
    expect(falling?.change).toBeCloseTo(-13.5, 0);
    expect(formatChange(falling!.change!, formatBeats)).toMatch(/^Giảm 1[34] nhịp\/phút$/);
  });

  it("looks only at its own range, today included", () => {
    const points = series(91, (ago) => (ago < 28 ? 50 : 70));
    expect(measureTrend(points, TODAY, 4)?.average).toBe(50);
    expect(measureTrend(points, TODAY, 4)?.count).toBe(28);
    const long = measureTrend(points, TODAY, 13);
    expect(long?.count).toBe(91);
    // Week by week, or three months of nights would be a scribble.
    expect(long?.line).toHaveLength(13);
    expect(long?.line.at(-1)).toEqual({ day: TODAY, value: 50 });
    expect(measureTrend([...points, { day: addDays(TODAY, 1), value: 999 }], TODAY, 4)?.average).toBe(50);
  });

  it("does not name a change that rounds to nothing", () => {
    expect(formatChange(0.4, formatBeats)).toBe("Chưa thay đổi rõ");
    expect(formatChange(0, formatMinutes)).toBe("Chưa thay đổi rõ");
    expect(formatChange(20.2, formatMinutes)).toBe("Tăng 20 phút");
    expect(formatChange(-1.26, formatSessions)).toBe("Giảm 1,3 buổi");
  });
});

describe("sessions in a week", () => {
  const metrics = Object.fromEntries(ACTIVITY_KEYS.map((key) => [key, null])) as ActivityMetrics;
  const run = (day: string, session: CardioSession) => ({ ...metrics, day, session, startTime: null, effort: null });
  const lift = (day: string, session: "strength_a" | "strength_b"): ExerciseSetLog => ({ day, exercise: "back-squat", session, rir: null, sets: [{ kg: 60, amount: 8, at: null }] });
  const planned = (day: string, session: Session, done: boolean) => ({ day, session, done, busy: false });

  const plan = [
    planned("2026-11-09", "strength_a", true),
    // A run took the place of the match.
    planned("2026-11-10", "football", false),
    // Ticked off without numbers.
    planned("2026-11-12", "zone2", true),
    planned("2026-11-13", "rest", false),
  ];
  const logs = [lift("2026-11-09", "strength_a"), lift("2026-11-18", "strength_b")];
  const workouts = [run("2026-11-10", "match_sim")];

  it("counts the same as the summary of that week", () => {
    const [week] = sessionsPerWeek({ firstDay: "2026-11-09", today: TODAY, weeks: 4 }, plan, logs, workouts);
    const { done, extra } = weekStats(plan, logs, workouts);
    expect(week).toEqual({ day: "2026-11-09", value: 3 });
    expect(week.value).toBe(done + extra);
  });

  it("starts with the first whole week and leaves this one out", () => {
    const weeks = (firstDay: string) => sessionsPerWeek({ firstDay, today: TODAY, weeks: 13 }, plan, logs, workouts).map(({ day }) => day);
    expect(weeks("2026-11-18")).toEqual([]);
    expect(weeks("2026-11-10")).toEqual([]);
    expect(weeks("2026-11-02")).toEqual(["2026-11-02", "2026-11-09"]);
    expect(weeks("2020-01-01")).toHaveLength(13);
  });

  it("counts what was recorded in a week without a plan", () => {
    expect(sessionsPerWeek({ firstDay: "2026-11-09", today: TODAY, weeks: 4 }, [], logs, workouts)).toEqual([{ day: "2026-11-09", value: 2 }]);
  });

  it("says nothing before there is a whole week, and no direction from a few", () => {
    expect(sessionTrend([])).toBeNull();
    expect(sessionTrend([{ day: "2026-11-02", value: 4 }, { day: "2026-11-09", value: 1 }])).toMatchObject({ average: 2.5, change: null });
  });
});

describe("bedtime", () => {
  it("keeps both sides of midnight together", () => {
    expect(["12:00", "23:50", "00:10", "11:59"].map(minutesSinceNoon)).toEqual([0, 710, 730, 1439]);
    expect([0, 710, 730, 1439.6].map(formatSinceNoon)).toEqual(["12:00", "23:50", "00:10", "12:00"]);
    const known = series(8, (ago) => minutesSinceNoon(ago % 2 === 0 ? "23:40:00" : "00:20:00"));
    expect(formatSinceNoon(measureTrend(known, TODAY, 4)!.average)).toBe("00:00");
    expect(spreadOf(known, TODAY, 4)).toBeCloseTo(21.4, 1);
  });

  it("needs a week of nights", () => {
    expect(spreadOf(series(6, () => 700), TODAY, 4)).toBeNull();
    expect(spreadOf(series(7, () => 700), TODAY, 4)).toBe(0);
  });
});

describe("endurance", () => {
  const none = Object.fromEntries(ACTIVITY_KEYS.map((key) => [key, null])) as ActivityMetrics;
  const workout = (ago: number, session: CardioSession, metrics: Partial<ActivityMetrics>) => ({ ...none, ...metrics, day: addDays(TODAY, -ago), session, startTime: null, effort: null });

  it("shows the best of every three runs, because their kinds differ in speed", () => {
    const speeds = [15, 12, 11, 14, 12, 10];
    const runs = speeds.map((topSpeed, i) => workout(1 + i * 7, "match_sim", { topSpeed }));
    expect(runSpeeds([...runs, workout(50, "match_sim", {}), workout(51, "zone2", { topSpeed: 20 })])).toEqual([
      { day: addDays(TODAY, -22), value: 14 },
      { day: addDays(TODAY, -15), value: 14 },
      { day: addDays(TODAY, -8), value: 14 },
      { day: addDays(TODAY, -1), value: 15 },
    ]);
    expect(runSpeeds(runs.slice(0, 2))).toEqual([]);
  });

  it("takes matches with both a distance and a time", () => {
    const matches = [workout(1, "football", { distanceKm: 6, durationMinutes: 60 }), workout(3, "football", { distanceKm: 5 }), workout(5, "football", { distanceKm: 0, durationMinutes: 60 }), workout(7, "match_sim", { distanceKm: 6, durationMinutes: 60 }), workout(9, "football", { distanceKm: 4.5, durationMinutes: 50 })];
    expect(matchDistances(matches)).toEqual([{ day: addDays(TODAY, -9), value: 90 }, { day: addDays(TODAY, -1), value: 100 }]);
  });
});
