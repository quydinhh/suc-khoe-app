import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { planEasy, planSimulation, type Heart, type Workout } from "./conditioning";
import { cycleOn } from "./cycle";
import { clock, DEFAULT_FAST, formatLength, inclineFor, locate, speedsFor, stagesFor, timeline, totalSeconds } from "./run";

/** Nothing known besides the workouts. */
const NO_HEART: Heart = { watchMax: null, ageMax: null, resting: null };

function run(day: string, numbers: Partial<Workout>): Workout {
  return {
    day,
    session: "match_sim",
    startTime: null,
    effort: null,
    durationMinutes: null,
    distanceKm: null,
    calories: null,
    avgHr: null,
    maxHr: null,
    avgSpeed: null,
    topSpeed: null,
    aerobicEffect: null,
    anaerobicEffect: null,
    recoveryHours: null,
    zone1Minutes: null,
    zone2Minutes: null,
    zone3Minutes: null,
    zone4Minutes: null,
    zone5Minutes: null,
    hrEnd: null,
    hrAfter: null,
    ...numbers,
  } as Workout;
}

/** The first week of training, and the week given counted from it. */
const START = "2026-11-02";
const week = (number: number) => cycleOn(addDays(START, 7 * (number - 1)), START);
/** A run that left the heart far below match intensity. */
const EASY = { zone3Minutes: 0, zone4Minutes: 0, zone5Minutes: 0 };
const FULL = { short: false, extra: 0, incline: 6 };
const SHORT = { ...FULL, short: true };

describe("speeds", () => {
  it("steps down from fast to walking in half kilometres", () => {
    for (let burst = 8; burst <= 18; burst += 0.5) {
      for (const kind of ["bursts", "long"] as const) {
        const { fast, steady, jog, walk } = speedsFor(kind, burst, 0);
        expect(fast).toBeGreaterThan(steady);
        expect(steady).toBeGreaterThanOrEqual(jog);
        expect(jog).toBeGreaterThan(walk);
        for (const speed of [fast, steady, jog, walk]) expect(speed * 2).toBe(Math.round(speed * 2));
      }
    }
  });

  it("keeps to what a treadmill can do", () => {
    expect(speedsFor("bursts", 3, 0).fast).toBe(8);
    expect(speedsFor("bursts", 40, 0).fast).toBe(18);
  });

  it("goes slower uphill, but still faster than the warm-up", () => {
    expect(speedsFor("hill", 10.5, 6)).toMatchObject({ fast: 8, walk: 4 });
    for (let burst = 8; burst <= 18; burst += 0.5) {
      const { fast, jog, walk } = speedsFor("hill", burst, 6);
      expect(fast).toBeGreaterThan(jog);
      expect(jog).toBeGreaterThan(walk);
      expect(fast).toBeLessThan(speedsFor("bursts", burst, 0).fast);
    }
  });
});

describe("timeline", () => {
  const segments = timeline(stagesFor("bursts", FULL));

  it("has two halves of six rounds with a pause between them", () => {
    expect(segments.filter(({ pace }) => pace === "fast")).toHaveLength(12);
    expect(totalSeconds(segments)).toBe((7 + 12 + 3 + 12 + 3) * 60);
    expect(totalSeconds(timeline(stagesFor("bursts", SHORT)))).toBe((7 + 12 + 3) * 60);
    expect(totalSeconds(timeline(stagesFor("long", FULL)))).toBe((7 + 28 + 3) * 60);
  });

  it("changes the incline only while walking", () => {
    const hill = timeline(stagesFor("hill", FULL));
    expect(totalSeconds(hill)).toBe((6 + 12 + 3 + 12 + 3) * 60);
    expect(hill.filter(({ pace }) => pace === "fast").every(({ incline }) => incline === 6)).toBe(true);
    const changes = hill.filter((segment, index) => index > 0 && segment.incline !== hill[index - 1].incline);
    expect(changes.map(({ stage, pace }) => [stage, pace])).toEqual([
      ["Hiệp 1", "walk"],
      ["Nghỉ giữa hiệp", "walk"],
      ["Hiệp 2", "walk"],
      ["Thả lỏng", "walk"],
    ]);
    expect(timeline(stagesFor("bursts", FULL)).every(({ incline }) => incline === 0)).toBe(true);
  });

  it("finds the segment that is running and what is left of it", () => {
    expect(locate(segments, -0.2)).toEqual({ index: 0, left: 120 });
    expect(locate(segments, 119)).toEqual({ index: 0, left: 1 });
    expect(locate(segments, 120)).toEqual({ index: 1, left: 180 });
    expect(segments[locate(segments, 7 * 60)!.index]).toMatchObject({ stage: "Hiệp 1", round: 1, pace: "fast" });
    expect(locate(segments, totalSeconds(segments))).toBeNull();
  });
});

describe("planning the next run", () => {
  it("starts from a fixed speed and says so", () => {
    const plan = planSimulation([], NO_HEART, week(1));
    expect(plan).toMatchObject({ kind: "bursts", burst: DEFAULT_FAST, size: { short: false, extra: 0 }, pulse: null });
    expect(plan.reason).toContain("khởi điểm");
  });

  it("goes easier on a poor morning", () => {
    const runs = [run("2026-11-10", { topSpeed: 9, ...EASY })];
    expect(planSimulation(runs, NO_HEART, week(1), "full").burst).toBe(10);
    expect(planSimulation(runs, NO_HEART, week(1), "steady")).toMatchObject({ burst: 9, size: { short: false }, reason: "Hôm nay giữ tốc độ lần trước." });
    expect(planSimulation(runs, NO_HEART, week(1), "reduced")).toMatchObject({ burst: 8, size: { short: true }, reason: "Sáng nay còn mệt: chậm hơn lần trước 1 km/h." });
  });

  it("does not take a speed at its word that is far above the ones before", () => {
    const speeds = (...topSpeeds: number[]) => topSpeeds.map((topSpeed, index) => run(`2026-11-${10 + index}`, { topSpeed, ...EASY })).reverse();
    const odd = planSimulation(speeds(10.5, 11, 16.2), NO_HEART, week(2));
    expect(odd).toMatchObject({ burst: 13, reason: "Lần trước ghi 16,2 km/h, cao bất thường nên chỉ tăng từng bước." });
    expect(planSimulation(speeds(10.5, 11.5, 12, 12.5), NO_HEART, week(2))).toMatchObject({ burst: 13.5, reason: expect.stringContaining("nên tăng 1 km/h") });
    // The odd one stays capped once it is no longer the last.
    expect(planSimulation(speeds(10.5, 11, 16.2, 11.5), NO_HEART, week(2)).burst).toBe(13);
    expect(planSimulation(speeds(18), NO_HEART, week(1)).burst).toBe(13.5);
  });

  it("takes turns between the three runs without falling back in speed", () => {
    const hard = { zone3Minutes: 10, zone4Minutes: 6, zone5Minutes: 0 };
    const bursts = run("2026-11-10", { topSpeed: 11, ...hard });
    const long = run("2026-11-17", { topSpeed: 10, ...hard });
    const hill = run("2026-11-24", { topSpeed: 8.5, ...hard });
    expect(planSimulation([bursts], NO_HEART, week(4))).toMatchObject({ kind: "long", burst: 11.5 });
    expect(planSimulation([long, bursts], NO_HEART, week(4))).toMatchObject({ kind: "hill", burst: 11.5 });
    expect(planSimulation([hill, long, bursts], NO_HEART, week(4))).toMatchObject({ kind: "bursts", burst: 11.5 });
  });

  it("holds the speed after a run to exhaustion", () => {
    expect(planSimulation([run("2026-11-10", { topSpeed: 11, effort: 10 })], NO_HEART, week(2)).burst).toBe(11);
  });

  it("adds only half a step after a run that felt very hard or left no numbers to judge it by", () => {
    const after = (metrics: Parameters<typeof run>[1]) => planSimulation([run("2026-11-10", { topSpeed: 11, ...metrics })], NO_HEART, week(2));
    expect(after(EASY)).toMatchObject({ burst: 12, reason: expect.stringContaining("nên tăng 1 km/h") });
    expect(after({ ...EASY, effort: 9 })).toMatchObject({ burst: 11.5, reason: expect.stringContaining("bạn thấy rất nặng") });
    expect(after({})).toMatchObject({ kind: "bursts", burst: 11.5, reason: expect.stringContaining("Chưa đủ số") });
    // Zones 3 and 4 are missing, not zero.
    expect(after({ zone5Minutes: 4 })).toMatchObject({ burst: 11.5, reason: expect.stringContaining("Chưa đủ số") });
  });
});

describe("a training cycle", () => {
  it("adds rounds from week to week and halves the light one", () => {
    const minutes = (number: number, kind: "bursts" | "long") => totalSeconds(timeline(stagesFor(kind, planSimulation([], NO_HEART, week(number)).size))) / 60;
    expect([1, 2, 3, 4, 5, 6].map((number) => minutes(number, "bursts"))).toEqual([37, 41, 41, 45, 22, 37]);
    expect([1, 4, 5].map((number) => minutes(number, "long"))).toEqual([38, 45, 24]);
    expect(planEasy([], NO_HEART, week(3)).title).toBe("40 phút nhẹ");
  });

  it("holds the speed in a light week and ignores that run afterwards", () => {
    const build = run("2026-11-24", { topSpeed: 11, ...EASY });
    expect(planSimulation([build], NO_HEART, week(5))).toMatchObject({ kind: "bursts", burst: 11, size: { short: true }, reason: "Tuần nhẹ: chạy nửa bài, giữ tốc độ cũ." });
    expect(planSimulation([build], NO_HEART, week(5), "reduced")).toMatchObject({ burst: 10, reason: "Tuần nhẹ: chạy nửa bài, sáng nay còn mệt nên chậm hơn lần trước 1 km/h." });
    const light = run("2026-12-01", { topSpeed: 14 });
    expect(planSimulation([light, build], NO_HEART, week(6))).toMatchObject({ burst: 12 });
  });

  it("climbs steeper every cycle, but never so steep that it turns into a walk", () => {
    expect([1, 2, 3, 4, 9].map((cycle) => inclineFor(cycle, 14))).toEqual([6, 8, 10, 12, 12]);
    expect([1, 2, 3, 4, 9].map((cycle) => inclineFor(cycle, 10.5))).toEqual([6, 8, 10, 10, 10]);
    expect(inclineFor(9, 8)).toBe(6);
  });
});

it("writes lengths and clocks", () => {
  expect(formatLength(45)).toBe("45 giây");
  expect(formatLength(180)).toBe("3 phút");
  expect(clock(65)).toBe("1:05");
});
