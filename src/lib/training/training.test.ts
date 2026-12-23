import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SESSIONS } from "@/lib/plan/sessions";
import { EXERCISE_IDS, EXERCISES, exerciseImage } from "./exercises";
import { GUIDES, mainExercises, summarizeWeek } from "./guides";
import { readinessBand, trainingAdvice } from "./readiness";

describe("exercise library", () => {
  it("has a drawing for every frame and no unused drawings", () => {
    const expected = EXERCISE_IDS.flatMap((id) =>
      ([1, 2] as const).flatMap((frame) => exerciseImage(id, frame) ?? []),
    );
    for (const path of expected) expect(existsSync(`public${path}`), path).toBe(true);
    const files = readdirSync("public/exercises").filter((name) => name.endsWith(".svg"));
    expect(files.sort()).toEqual(expected.map((path) => path.replace("/exercises/", "")).sort());
  });

  it("returns no second drawing for single-frame exercises", () => {
    expect(EXERCISES.plank.frames).toBe(1);
    expect(exerciseImage("plank", 2)).toBeNull();
  });
});

describe("session guides", () => {
  it("never offers an exercise as its own alternative", () => {
    for (const session of SESSIONS) {
      for (const block of GUIDES[session].blocks) {
        if (block.kind !== "exercises") continue;
        for (const item of block.items) {
          expect(item.alternatives?.map((a) => a.exercise) ?? []).not.toContain(item.exercise);
        }
      }
    }
  });

  it("keeps the owner's two gym programs complete and in order", () => {
    expect(mainExercises("strength_a")).toEqual([
      "back-squat",
      "bench-press",
      "romanian-deadlift",
      "lat-pulldown",
      "dumbbell-curl",
      "triceps-pushdown",
      "plank",
    ]);
    expect(mainExercises("strength_b")).toEqual([
      "bulgarian-split-squat",
      "hip-thrust",
      "dumbbell-shoulder-press",
      "seated-cable-row",
      "hammer-curl",
      "overhead-cable-triceps",
      "copenhagen-plank",
      "standing-calf-raise",
    ]);
    expect(mainExercises("zone2")).toEqual([]);
  });

  it("sums a week without counting rest days", () => {
    const summary = summarizeWeek([
      { session: "strength_a", done: true },
      { session: "football", done: false },
      { session: "rest", done: false },
      { session: "zone2", done: false },
    ]);
    expect(summary).toEqual({
      sessions: 3,
      done: 1,
      minutes: 60 + 82.5 + 47.5,
      byTone: { strength: 1, intense: 1, easy: 1 },
    });
  });
});

describe("readinessBand", () => {
  it.each([
    [100, "Rất tốt"],
    [90, "Rất tốt"],
    [89, "Tốt"],
    [80, "Tốt"],
    [79, "Trung bình"],
    [70, "Trung bình"],
    [69, "Thấp"],
    [60, "Thấp"],
    [59, "Cần chú ý"],
    [0, "Cần chú ý"],
  ])("puts %i in %s", (score, label) => {
    expect(readinessBand(score).label).toBe(label);
  });
});

describe("trainingAdvice", () => {
  const none = { readiness: null, energy: null, soreness: null, sleepMinutes: null };

  it("stays silent without any input and on rest days", () => {
    expect(trainingAdvice("strength_a", none)).toBeNull();
    expect(trainingAdvice("rest", { ...none, readiness: 95 })).toBeNull();
  });

  it("follows the readiness score", () => {
    const level = (readiness: number) => trainingAdvice("strength_a", { ...none, readiness })?.level;
    expect([85, 75, 65, 40].map(level)).toEqual(["full", "steady", "reduced", "recover"]);
  });

  it("lets the owner's own rating move the day away from the score", () => {
    const level = (readiness: number, energy: number | null, soreness: number | null) => trainingAdvice("strength_a", { ...none, readiness, energy, soreness })?.level;
    expect(level(85, 2, null)).toBe("reduced");
    expect(level(85, null, 5)).toBe("recover");
    expect(level(65, 2, null)).toBe("recover");
    expect(level(75, 5, 1)).toBe("full");
    expect(level(50, 3, 3)).toBe("reduced");
    expect(level(50, 5, 1)).toBe("reduced");
  });

  it("works from the ratings alone when there is no score", () => {
    expect(trainingAdvice("zone2", { ...none, energy: 4, soreness: 2 })?.level).toBe("full");
    expect(trainingAdvice("strength_b", { ...none, energy: 3, soreness: 4 })?.level).toBe("reduced");
  });

  it("holds back after a night of six hours or less", () => {
    expect(trainingAdvice("strength_a", { ...none, readiness: 90, sleepMinutes: 350 })?.level).toBe("steady");
    expect(trainingAdvice("strength_a", { ...none, readiness: 90, sleepMinutes: 380 })?.level).toBe("full");
    expect(trainingAdvice("strength_a", { ...none, sleepMinutes: 350 })).toBeNull();
  });

  it("offers an easy day only for sessions the planner can move", () => {
    expect(trainingAdvice("strength_b", { ...none, readiness: 50 })?.offerEasy).toBe(true);
    expect(trainingAdvice("match_sim", { ...none, readiness: 50 })?.offerEasy).toBe(true);
    expect(trainingAdvice("football", { ...none, readiness: 50 })?.offerEasy).toBe(false);
    expect(trainingAdvice("zone2", { ...none, readiness: 50 })?.offerEasy).toBe(false);
  });
});
