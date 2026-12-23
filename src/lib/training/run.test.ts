import { describe, expect, it } from "vitest";
import { planSimulation, type Workout } from "./conditioning";
import { clock, DEFAULT_FAST, formatLength, locate, speedsFor, stagesFor, timeline, totalSeconds } from "./run";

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

describe("speeds", () => {
  it("steps down from fast to walking in half kilometres", () => {
    for (let burst = 8; burst <= 18; burst += 0.5) {
      for (const kind of ["bursts", "long"] as const) {
        const { fast, steady, jog, walk } = speedsFor(kind, burst);
        expect(fast).toBeGreaterThan(steady);
        expect(steady).toBeGreaterThanOrEqual(jog);
        expect(jog).toBeGreaterThan(walk);
        for (const speed of [fast, steady, jog, walk]) expect(speed * 2).toBe(Math.round(speed * 2));
      }
    }
  });

  it("keeps to what a treadmill can do", () => {
    expect(speedsFor("bursts", 3).fast).toBe(8);
    expect(speedsFor("bursts", 40).fast).toBe(18);
  });
});

describe("timeline", () => {
  const segments = timeline(stagesFor("bursts", false));

  it("has two halves of six rounds with a pause between them", () => {
    expect(segments.filter(({ pace }) => pace === "fast")).toHaveLength(12);
    expect(totalSeconds(segments)).toBe((7 + 12 + 3 + 12 + 3) * 60);
    expect(totalSeconds(timeline(stagesFor("bursts", true)))).toBe((7 + 12 + 3) * 60);
    expect(totalSeconds(timeline(stagesFor("long", false)))).toBe((7 + 28 + 3) * 60);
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
    const plan = planSimulation([]);
    expect(plan).toMatchObject({ kind: "bursts", burst: DEFAULT_FAST, short: false, pulse: null });
    expect(plan.reason).toContain("khởi điểm");
  });

  it("goes easier on a poor morning", () => {
    const runs = [run("2026-11-10", { topSpeed: 9 })];
    expect(planSimulation(runs, "full").burst).toBe(10);
    expect(planSimulation(runs, "steady")).toMatchObject({ burst: 9.5, short: false });
    expect(planSimulation(runs, "reduced")).toMatchObject({ burst: 9, short: true });
  });

  it("does not fall back after the slower four-minute run", () => {
    const hard = { zone3Minutes: 10, zone4Minutes: 6, zone5Minutes: 0 };
    const runs = [run("2026-11-17", { topSpeed: 10, ...hard }), run("2026-11-10", { topSpeed: 11, ...hard })];
    expect(planSimulation(runs)).toMatchObject({ kind: "bursts", burst: 11.5 });
  });

  it("holds the speed after a run to exhaustion", () => {
    expect(planSimulation([run("2026-11-10", { topSpeed: 11, effort: 10 })]).burst).toBe(11);
  });
});

it("writes lengths and clocks", () => {
  expect(formatLength(45)).toBe("45 giây");
  expect(formatLength(180)).toBe("3 phút");
  expect(clock(65)).toBe("1:05");
});
