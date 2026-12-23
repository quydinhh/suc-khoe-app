import { describe, expect, it } from "vitest";
import { cycleOn } from "./cycle";
import { guideFor } from "./guides";

const MONDAY = "2026-11-02";
const titles = (...args: Parameters<typeof guideFor>) => guideFor(...args).blocks.map((block) => block.title);
const jumps = (day: string) => guideFor("strength_a", cycleOn(day, MONDAY)).blocks.find((block) => block.title === "Nhanh nhạy")?.meta;

describe("the quickness block", () => {
  it("comes right before the lifts of both strength sessions and nowhere else", () => {
    const cycle = cycleOn(MONDAY, MONDAY);
    for (const session of ["strength_a", "strength_b"] as const) expect(titles(session, cycle)).toEqual(["Khởi động", "Nhanh nhạy", "Bài chính", "Thả lỏng"]);
    for (const session of ["football", "match_sim", "zone2", "rest"] as const) expect(titles(session, cycle)).not.toContain("Nhanh nhạy");
  });

  it("builds up over the cycle and drops in the light week", () => {
    expect(["2026-11-02", "2026-11-16", "2026-11-30"].map(jumps)).toEqual(["3 vòng, 8–10 phút", "4 vòng, 8–10 phút", "2 vòng, 5 phút"]);
  });

  it("is left out when the owner is tired", () => {
    const cycle = cycleOn(MONDAY, MONDAY);
    for (const level of ["reduced", "recover"] as const) expect(titles("strength_b", cycle, level)).not.toContain("Nhanh nhạy");
    expect(titles("strength_b", cycle, "steady")).toContain("Nhanh nhạy");
  });
});
