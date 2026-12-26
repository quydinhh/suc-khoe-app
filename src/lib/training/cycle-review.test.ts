import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import type { ExerciseSetLog } from "./coach";
import type { Workout } from "./conditioning";
import { cycleOn } from "./cycle";
import { compareAverages, reviewCycle, reviewLifts } from "./cycle-review";
import type { ExerciseId } from "./exercises";

const MONDAY = "2026-11-02";
const cycle = cycleOn(MONDAY, MONDAY);
const none = new Set<string>();

/** One session a week, given oldest first as [kg, reps]; returned newest first, like the database does. */
const lift = (exercise: ExerciseId, ...weeks: [kg: number | null, reps: number][]): ExerciseSetLog[] =>
  weeks
    .map(([kg, amount], week) => ({ day: addDays(MONDAY, week * 7), session: "strength_a" as const, exercise, sets: [1, 2, 3].map(() => ({ kg, amount, at: null })), rir: 2 }))
    .reverse();

describe("reviewLifts", () => {
  it("puts the lift that gained most first, by share and not by kilos", () => {
    const { gained, stuck } = reviewLifts([...lift("back-squat", [80, 6], [82.5, 6], [85, 6]), ...lift("bench-press", [20, 6], [22.5, 6], [25, 6])], none, cycle);
    expect(gained.map(({ exercise }) => exercise)).toEqual(["bench-press", "back-squat"]);
    expect(gained[1]).toEqual({ exercise: "back-squat", from: { kg: 80, reps: 6 }, to: { kg: 85, reps: 6 } });
    expect(stuck).toEqual([]);
  });

  it("counts more reps at the same weight", () => {
    expect(reviewLifts(lift("back-squat", [80, 6], [80, 7], [80, 8]), none, cycle).gained[0].to).toEqual({ kg: 80, reps: 8 });
  });

  it("does not let one bad last day undo the weeks before", () => {
    expect(reviewLifts(lift("back-squat", [80, 6], [82.5, 6], [85, 6], [70, 5]), none, cycle).gained[0].to.kg).toBe(85);
  });

  it("leaves out days the body had not recovered", () => {
    const logs = lift("back-squat", [80, 6], [82.5, 6], [60, 5], [60, 5]);
    expect(reviewLifts(logs, new Set([logs[0].day, logs[1].day]), cycle).gained[0].to.kg).toBe(82.5);
  });

  it("calls a lift stuck only after three sessions, main lifts first", () => {
    const logs = [...lift("lat-pulldown", [50, 8], [50, 8], [50, 8]), ...lift("back-squat", [80, 6], [80, 6], [80, 6]), ...lift("bench-press", [25, 6], [25, 6])];
    expect(reviewLifts(logs, none, cycle)).toMatchObject({ gained: [], stuck: [{ exercise: "back-squat" }, { exercise: "lat-pulldown" }] });
  });

  it("says nothing about exercises without a weight", () => {
    expect(reviewLifts(lift("back-squat", [null, 6], [null, 8], [null, 10]), none, cycle)).toEqual({ gained: [], stuck: [] });
  });
});

describe("compareAverages", () => {
  const around = (mean: number, count = 20) => Array.from({ length: count }, (_, i) => mean + (i % 2 ? 30 : -30));

  it("needs enough on both sides", () => {
    expect(compareAverages(around(420, 5), around(420), 14)).toBeNull();
    expect(compareAverages(around(420), around(420, 5), 14)).toEqual({ value: 420, count: 20, change: null });
  });

  it("mentions a change only when it stands out from the ups and downs", () => {
    expect(compareAverages(around(430), around(420), 14)?.change).toBe(0);
    expect(compareAverages(around(480), around(420), 14)?.change).toBe(60);
  });
});

describe("reviewCycle", () => {
  const workout = (week: number, fields: Partial<Workout>) => ({ day: addDays(MONDAY, week * 7 + 1), session: "match_sim", topSpeed: null, durationMinutes: null, distanceKm: null, ...fields }) as Workout;
  const runs = (...speeds: number[]) => speeds.map((topSpeed, week) => workout(week, { topSpeed }));
  const days = (done: number) => Array.from({ length: 12 }, (_, i) => ({ day: addDays(MONDAY, i * 2), session: "strength_a" as const, busy: false, done: i < done }));
  const review = (over: Partial<Parameters<typeof reviewCycle>[0]> = {}) =>
    reviewCycle({ cycle, days: days(12), logs: [], tired: none, now: { workouts: [], nights: [] }, before: { workouts: [], nights: [] }, ...over });
  const nights = (minutes: number) => Array.from({ length: 20 }, () => minutes);

  it("covers the four weeks that build up", () => {
    expect(review()).toMatchObject({ from: "2026-11-02", to: "2026-11-29", sessions: { done: 12, planned: 12 }, focus: null, topSpeed: null, matchPace: null, sleep: null });
  });

  it("needs three runs on both sides to compare speed", () => {
    expect(review({ now: { workouts: runs(14, 16), nights: [] } }).topSpeed).toBeNull();
    expect(review({ now: { workouts: runs(14, 16, 12), nights: [] } }).topSpeed).toEqual({ value: 16, change: null });
    expect(review({ now: { workouts: runs(14, 16, 12), nights: [] }, before: { workouts: runs(14, 13, 12), nights: [] } }).topSpeed).toEqual({ value: 16, change: 2 });
  });

  it("names one thing for the next cycle: coming, then sleeping, then the lift that did not move", () => {
    const logs = lift("back-squat", [80, 6], [80, 6], [80, 6]);
    const short = { workouts: [], nights: nights(380) };
    expect(review({ logs, days: days(8), now: short }).focus).toBe("Chu kỳ sau: đi đủ buổi trước, rồi mới tính tăng tạ.");
    expect(review({ logs, now: short }).focus).toBe("Chu kỳ sau: ngủ từ 7 giờ mỗi đêm.");
    expect(review({ logs, now: { workouts: [], nights: nights(440) } }).focus).toMatch(/^Chu kỳ sau: Barbell Back Squat đổi sang \d/);
  });
});
