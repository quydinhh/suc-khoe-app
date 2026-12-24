import { describe, expect, it } from "vitest";
import { ACTIVITY_KEYS, type ActivityMetrics } from "@/lib/activity-form";
import { easyBand, heartLimit, planFor, planSimulation, reviewWorkout, type Heart, type Workout } from "./conditioning";
import { cycleOn } from "./cycle";

const EMPTY = Object.fromEntries(ACTIVITY_KEYS.map((key) => [key, null])) as ActivityMetrics;
const workout = (day: string, session: Workout["session"], metrics: Partial<Workout>): Workout => ({ ...EMPTY, day, session, startTime: "20:00", effort: null, ...metrics });
const match = (day: string, avgHr: number, maxHr: number) => workout(day, "football", { avgHr, maxHr, zone3Minutes: 10, zone4Minutes: 15, zone5Minutes: 1 });
const heart = (values: Partial<Heart>): Heart => ({ watchMax: null, ageMax: null, resting: null, ...values });

const CYCLE = cycleOn("2026-11-18", "2026-11-09");
const WATCH = heart({ watchMax: 200, resting: 60 });

describe("the limit the zones follow from", () => {
  it("is what the watch is set to, with or without workouts", () => {
    expect(heartLimit([], WATCH)).toEqual({ max: 200, from: "watch" });
    expect(heartLimit([match("2026-11-17", 160, 182)], { ...WATCH, ageMax: 188 })).toEqual({ max: 200, from: "watch" });
  });

  it("goes above the watch only when two hard sessions did", () => {
    const [once, twice] = [match("2026-11-17", 175, 208), match("2026-11-19", 172, 205)];
    expect(heartLimit([once], WATCH)?.max).toBe(200);
    expect(heartLimit([twice, once], WATCH)).toEqual({ max: 208, from: "sessions" });
    // One slip of the watch is no reason, however high its average is.
    expect(heartLimit([match("2026-11-19", 178, 228), match("2026-11-17", 160, 185)], WATCH)?.max).toBe(200);
  });

  it("is a guess by age until a hard session shows more", () => {
    const byAge = heart({ ageMax: 188 });
    expect(heartLimit([], heart({}))).toBeNull();
    expect(heartLimit([], byAge)).toEqual({ max: 188, from: "age" });
    expect(heartLimit([match("2026-11-17", 160, 180)], byAge)).toEqual({ max: 180, from: "sessions" });
    expect(heartLimit([match("2026-11-17", 165, 196)], byAge)).toEqual({ max: 196, from: "sessions" });
    // Someone who never went all out: not as low as their peak, not as high as the guess.
    expect(heartLimit([match("2026-11-17", 140, 160)], byAge)).toEqual({ max: 177, from: "age" });
  });
});

describe("the easy zone", () => {
  it("is the watch's own when the resting heart rate is known", () => {
    // 59% and 74% of the 140 beats between 60 and 200, one beat short of the next zone.
    expect(easyBand(200, 60)).toEqual([143, 163]);
    expect(planFor("zone2", [], WATCH, CYCLE)).toMatchObject({ text: expect.stringContaining("“Ưa khí cơ bản” trên đồng hồ"), targets: [{ value: "143–163" }] });
    expect(planFor("football", [], WATCH, CYCLE)?.targets[0]).toEqual({ label: "Zone 2", value: "143–163" });
  });

  it("falls back to a share of the limit without a resting heart rate", () => {
    expect(easyBand(200, null)).toEqual([128, 152]);
    expect(planFor("zone2", [], heart({ watchMax: 200 }), CYCLE)?.text).toContain("tối đa trên đồng hồ (200)");
    expect(planFor("zone2", [], heart({ ageMax: 188, resting: 60 }), CYCLE)?.text).toContain("ước tính theo tuổi (188)");
  });

  it("says so when the sessions went above what the watch is set to", () => {
    const text = planFor("zone2", [match("2026-11-19", 172, 205), match("2026-11-17", 175, 208)], WATCH, CYCLE)?.text;
    expect(text).toContain("Bạn từng lên tới 208, cao hơn mức cài trên đồng hồ (200).");
  });

  it("judges an easy run by the zone the app had asked for", () => {
    const run = (avgHr: number) => reviewWorkout(workout("2026-11-18", "zone2", { avgHr, maxHr: avgHr + 10 }), [], WATCH)[0];
    expect(run(150)).toMatchObject({ tone: "good", text: expect.stringContaining("đúng vùng nhẹ") });
    expect(run(164)).toMatchObject({ tone: "watch", text: expect.stringContaining("143–163") });
    expect(run(135).text).toContain("nhẹ hơn vùng");
  });
});

describe("how hard a session was", () => {
  const run = (avgHr: number) => workout("2026-11-17", "match_sim", { avgHr, maxHr: avgHr + 15, topSpeed: 12 });

  it("can be told from the watch's limit without any other session", () => {
    expect(reviewWorkout(match("2026-11-17", 170, 192), [], WATCH)[0].text).toContain("85% mức tối đa");
    expect(planSimulation([run(150)], WATCH, CYCLE).burst).toBe(13);
    expect(planSimulation([run(170)], WATCH, CYCLE).burst).toBe(12.5);
  });

  it("stays unknown when there is only a guess by age", () => {
    const byAge = heart({ ageMax: 188 });
    expect(reviewWorkout(match("2026-11-17", 170, 192), [], byAge).some(({ text }) => text.includes("mức tối đa"))).toBe(false);
    // Unknown never means light: half a step, not a whole one.
    expect(planSimulation([run(130)], byAge, CYCLE)).toMatchObject({ burst: 12.5, pulse: { bursts: "160–179" } });
    expect(planSimulation([run(130), match("2026-11-10", 140, 160)], byAge, CYCLE).burst).toBe(12.5);
  });
});
