import { describe, expect, it } from "vitest";
import type { ActivityMetrics } from "@/lib/activity-form";
import type { ExerciseSetLog } from "./coach";
import { pastWeeks } from "./history";

const NOTHING = { startTime: null, durationMinutes: null, distanceKm: null, calories: null, avgHr: null, maxHr: null } as unknown as ActivityMetrics;
const match = (day: string, numbers: Partial<ActivityMetrics> = {}) => ({ ...NOTHING, ...numbers, day, session: "football" as const });
const lift = (day: string, exercise: ExerciseSetLog["exercise"], kg: number): ExerciseSetLog => ({
  day,
  exercise,
  session: "strength_a",
  sets: [{ kg, amount: 5, at: null }, { kg, amount: 5, at: null }],
  rir: 2,
});

describe("pastWeeks", () => {
  it("puts the newest first, week by week from Monday", () => {
    const weeks = pastWeeks(
      [
        { day: "2027-01-03", session: "zone2", done: true },
        { day: "2027-01-04", session: "strength_a", done: true },
        { day: "2027-01-05", session: "rest", done: true },
        { day: "2027-01-06", session: "strength_b", done: false },
      ],
      [],
      [],
    );
    expect(weeks).toEqual([
      { monday: "2027-01-04", sessions: [{ day: "2027-01-04", session: "strength_a", numbers: [] }] },
      { monday: "2026-12-28", sessions: [{ day: "2027-01-03", session: "zone2", numbers: [] }] },
    ]);
  });

  it("gives the weight moved and the sets of a strength session", () => {
    const [{ sessions }] = pastWeeks([{ day: "2027-01-04", session: "strength_a", done: true }], [lift("2027-01-04", "back-squat", 60), lift("2027-01-04", "lat-pulldown", 40)], []);
    expect(sessions).toEqual([{ day: "2027-01-04", session: "strength_a", numbers: ["1.000 kg", "4 hiệp"] }]);
  });

  it("keeps what was recorded beside the plan, with the two numbers that are known", () => {
    const [{ sessions }] = pastWeeks([{ day: "2027-01-04", session: "strength_a", done: true }], [], [match("2027-01-04", { durationMinutes: 65, avgHr: 152, distanceKm: 5.8 }), match("2027-01-05", { distanceKm: 5.8 })]);
    expect(sessions).toEqual([
      { day: "2027-01-05", session: "football", numbers: ["5,8 km"] },
      { day: "2027-01-04", session: "strength_a", numbers: [] },
      { day: "2027-01-04", session: "football", numbers: ["65 phút", "152 bpm"] },
    ]);
  });
});
