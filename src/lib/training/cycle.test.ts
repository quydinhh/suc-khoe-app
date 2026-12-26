import { describe, expect, it } from "vitest";
import { buildingDays, cycleAnchor, cycleNumbered, cycleOn, keepAnchor, lastBuilt, nextCycle, stageOf } from "./cycle";
import { cycleChanges } from "./cycle-changes";
import { guideFor, mainPrescriptions } from "./guides";

const MONDAY = "2026-11-02";
const first = cycleOn(MONDAY, MONDAY);

describe("cycleOn", () => {
  it("counts five weeks to a cycle, the last one light", () => {
    expect(cycleOn("2026-11-08", MONDAY)).toMatchObject({ number: 1, week: 1, light: false, start: MONDAY });
    expect(cycleOn("2026-11-30", MONDAY)).toMatchObject({ number: 1, week: 5, light: true, start: MONDAY });
    expect(cycleOn("2026-12-07", MONDAY)).toMatchObject({ number: 2, week: 1, light: false, start: "2026-12-07" });
    expect(nextCycle(cycleOn("2026-11-19", MONDAY))).toEqual(cycleOn("2026-12-07", MONDAY));
  });

  it("takes days before the start as the first week", () => {
    expect(cycleOn("2026-10-01", MONDAY)).toMatchObject({ number: 1, week: 1 });
  });

  it("goes through the three stages and round again", () => {
    expect([1, 2, 3, 4].map((number) => stageOf({ number }).name)).toEqual(["Nền tảng", "Sức mạnh", "Khối lượng", "Nền tảng"]);
  });
});

describe("lastBuilt", () => {
  it("is this cycle from its light week on, and the one before until then", () => {
    expect(lastBuilt(cycleOn("2026-11-29", MONDAY))).toBeNull();
    expect(lastBuilt(cycleOn("2026-11-30", MONDAY))).toEqual(first);
    expect(lastBuilt(cycleOn("2027-01-03", MONDAY))).toEqual(first);
    expect(lastBuilt(cycleOn("2027-01-04", MONDAY))).toEqual(cycleNumbered(2, first));
  });

  it("leaves the light week out", () => {
    expect(buildingDays(cycleNumbered(2, first))).toEqual(["2026-12-07", "2027-01-03"]);
  });
});

describe("cycleAnchor", () => {
  it("starts in the week of the first training", () => {
    expect(cycleAnchor([], "2026-11-05")).toBe(MONDAY);
    expect(cycleAnchor(["2026-11-04", "2026-11-13", "2026-11-27"], "2026-12-10")).toBe(MONDAY);
  });

  it("starts over after more than three weeks away", () => {
    expect(cycleAnchor(["2026-09-01", "2026-11-04"], "2026-11-10")).toBe(MONDAY);
    expect(cycleAnchor(["2026-09-01"], "2026-11-05")).toBe(MONDAY);
  });
});

describe("keepAnchor", () => {
  it("stays put until there was a long break", () => {
    expect(keepAnchor(MONDAY, "2026-11-20", "2026-12-10")).toBe(MONDAY);
    expect(keepAnchor(MONDAY, "2026-11-20", "2026-12-11")).toBe(MONDAY);
    expect(keepAnchor(MONDAY, "2026-11-20", "2026-12-12")).toBe("2026-12-07");
  });

  it("does not move again within the week that starts over", () => {
    const restarted = keepAnchor(MONDAY, "2026-11-01", "2026-12-08");
    expect(restarted).toBe("2026-12-07");
    expect(keepAnchor(restarted, "2026-11-01", "2026-12-10")).toBe(restarted);
    expect(keepAnchor(restarted, "2026-12-10", "2026-12-15")).toBe(restarted);
  });
});

describe("the program in a cycle", () => {
  it("is the owner's own in the first weeks", () => {
    for (const session of ["strength_a", "strength_b"] as const) expect(mainPrescriptions(session, first)).toEqual(mainPrescriptions(session));
  });

  it("halves the sets and drops the extras in a light week", () => {
    const light = guideFor("strength_a", cycleOn("2026-11-30", MONDAY));
    expect(light.minutes).toEqual([30, 40]);
    expect(light.blocks.map((block) => block.title)).toEqual(["Khởi động", "Nhanh nhạy", "Bài chính", "Thả lỏng"]);
    expect(mainPrescriptions("strength_a", cycleOn("2026-11-30", MONDAY)).map(({ target }) => target.sets)).toEqual([2, 2, 2, 2, 1, 1, 2]);
  });

  it("never lists an exercise twice in a session", () => {
    for (let number = 1; number <= 6; number++) {
      const cycle = { ...first, number };
      for (const session of ["strength_a", "strength_b"] as const) {
        const items = mainPrescriptions(session, cycle);
        expect(new Set(items.map((item) => item.exercise)).size).toBe(items.length);
        for (const item of items) expect(item.alternatives?.map((a) => a.exercise) ?? []).not.toContain(item.exercise);
      }
    }
  });

  it("says what the next cycle changes, also from a light week", () => {
    const changes = cycleChanges(first, nextCycle(first));
    expect(changes[0]).toEqual({ was: "Barbell Back Squat 3 × 6–8", now: "4 × 4–6" });
    expect(changes).toContainEqual({ was: "Lat Pulldown", now: expect.stringContaining("Pulldown") });
    expect(changes).toHaveLength(5 + 8);
    expect(cycleChanges(cycleOn("2026-11-30", MONDAY), nextCycle(first))).toEqual(changes);
  });
});
