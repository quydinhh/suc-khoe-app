import { describe, expect, it } from "vitest";
import { ACTIVITY_KEYS, type ActivityMetrics } from "@/lib/activity-form";
import { dailyNotes, unrecovered, weekStats, weekVerdict, type CoachDay, type CoachInput, type ExerciseSetLog } from "./coach";
import { heartBand, peakHr, planFor, planSimulation, reviewWorkout, type Workout } from "./conditioning";
import { cycleOn } from "./cycle";
import { liftHistories } from "./lifts";
import { sessionResult } from "./results";

const EMPTY = Object.fromEntries(ACTIVITY_KEYS.map((key) => [key, null])) as ActivityMetrics;

const workout = (day: string, session: Workout["session"], metrics: Partial<Workout> = {}): Workout => ({
  ...EMPTY,
  day,
  session,
  startTime: "20:00",
  effort: null,
  ...metrics,
});

const MATCH = workout("2026-11-17", "football", { avgHr: 160, maxHr: 180, durationMinutes: 60, recoveryHours: 60, zone3Minutes: 10, zone4Minutes: 20, zone5Minutes: 2 });
const EASY_RUN = workout("2026-11-10", "match_sim", { avgHr: 125, maxHr: 140, topSpeed: 9, zone3Minutes: 0, zone4Minutes: 0, zone5Minutes: 0 });
const HARD_RUN = { ...EASY_RUN, avgHr: 150, maxHr: 172, zone3Minutes: 8, zone4Minutes: 9 };

/** The second week of training. */
const CYCLE = cycleOn("2026-11-18", "2026-11-09");

const set = (kg: number, amount: number) => ({ kg, amount, at: null });
const squat = (day: string, kg: number): ExerciseSetLog => ({ day, exercise: "back-squat", session: "strength_a", rir: 2, sets: [set(kg, 8), set(kg, 8)] });

describe("workout review", () => {
  it("takes the highest heart rate from hard sessions only", () => {
    expect(peakHr([EASY_RUN])).toBeNull();
    expect(peakHr([EASY_RUN, MATCH])).toBe(180);
    expect(heartBand(180, [0.6, 0.75])).toEqual([108, 135]);
  });

  it("wants a second hard session to come close to the highest heart rate", () => {
    const peaks = (...values: number[]) => peakHr(values.map((maxHr) => ({ ...MATCH, maxHr })));
    expect(peaks(190, 188, 225)).toBe(190);
    expect(peaks(185, 191, 196)).toBe(196);
    expect(peaks(170, 185, 200)).toBe(185);
    expect(peaks(182)).toBe(182);
  });

  it("says when an easy run was too easy", () => {
    const easy = (avgHr: number) => reviewWorkout(workout("2026-11-18", "zone2", { avgHr }), [MATCH])[0].text;
    expect(easy(101)).toContain("nhẹ hơn vùng 115–137");
    expect(easy(125)).toContain("đúng vùng nhẹ");
    expect(easy(150)).toContain("cao hơn vùng nhẹ");
  });

  it("tells an easy run apart from one that replaces a match", () => {
    expect(reviewWorkout(EASY_RUN, [MATCH])).toMatchObject([{ tone: "watch", text: expect.stringContaining("Còn nhẹ so với trận thật") }]);
    expect(reviewWorkout(HARD_RUN, [MATCH])).toMatchObject([{ tone: "good", text: expect.stringContaining("17 phút") }]);
  });

  it("speeds up an easy run, then turns to long intervals once it is hard enough", () => {
    expect(planSimulation([MATCH, EASY_RUN], CYCLE)).toMatchObject({ kind: "bursts", burst: 10 });
    expect(planSimulation([MATCH, HARD_RUN], CYCLE).kind).toBe("long");
    expect(planFor("match_sim", [MATCH, EASY_RUN], CYCLE)?.targets[0]).toEqual({ label: "Chạy nhanh", value: "10 km/h" });
  });

  it("takes easy running and match targets from the peak", () => {
    expect(planFor("zone2", [MATCH], CYCLE)?.targets[0].value).toBe("115–137");
    expect(planFor("football", [MATCH], CYCLE)?.targets).toHaveLength(3);
    expect(planFor("zone2", [], CYCLE)).toMatchObject({ title: "35 phút nhẹ", targets: [] });
  });
});

const DAYS: CoachDay[] = [
  { day: "2026-11-16", session: "strength_a", busy: false, done: true },
  { day: "2026-11-17", session: "football", busy: false, done: true },
  { day: "2026-11-18", session: "rest", busy: false, done: false },
  { day: "2026-11-19", session: "football", busy: false, done: false },
  { day: "2026-11-20", session: "strength_b", busy: false, done: false },
];

const input = (values: Partial<CoachInput>): CoachInput => ({ day: "2026-11-18", time: "09:00", days: DAYS, nights: [], workouts: [], logs: [], increases: [], ...values });
const titles = (values: Partial<CoachInput>) => dailyNotes(input(values)).map((note) => note.title);

describe("dailyNotes", () => {
  it("asks for the numbers of finished sessions, but not once they are in", () => {
    expect(titles({})).toEqual(["Ghi lại Strength A Thứ Hai 16/11", "Gửi ảnh đá banh hôm qua"]);
    expect(titles({ logs: [squat("2026-11-16", 60)], workouts: [MATCH] })).toEqual([expect.stringContaining("Nhận xét đá banh")]);
  });

  it("warns before a hard session within two days of a match", () => {
    expect(unrecovered([MATCH], "2026-11-19", "09:00")).toBe(MATCH);
    expect(unrecovered([MATCH], "2026-11-20", "09:00")).toBeNull();
    // Today's own match is not what the legs still feel.
    expect(unrecovered([{ ...MATCH, day: "2026-11-19" }, MATCH], "2026-11-19", "12:00")).toBe(MATCH);
    expect(titles({ day: "2026-11-19", workouts: [MATCH], logs: [squat("2026-11-16", 60)] })[0]).toBe("Chân chưa hồi hết sau đá banh Thứ Ba 17/11");
  });

  it("notices short nights", () => {
    const nights = ["2026-11-16", "2026-11-17", "2026-11-18"].map((day) => ({ day, sleepMinutes: 360 }));
    expect(titles({ nights, days: [] })).toEqual(["Bạn đang thiếu ngủ"]);
    expect(titles({ nights: nights.map((night) => ({ ...night, sleepMinutes: 450 })), days: [] })).toEqual([]);
  });

  it("announces heavier lifts on the day they are due", () => {
    expect(titles({ day: "2026-11-20", days: DAYS.slice(-1), increases: ["Hip Thrust"] })).toEqual(["Hôm nay tăng một bài"]);
  });
});

describe("week numbers", () => {
  it("sums what was done within the week only", () => {
    const stats = weekStats(DAYS, [squat("2026-11-16", 60), squat("2026-11-09", 55)], [MATCH, EASY_RUN]);
    expect(stats).toEqual({ planned: 4, done: 2, tonnage: 960, hardMinutes: 32, calories: 0 });
  });

  it("points out open days", () => {
    expect(weekVerdict(DAYS, "2026-11-20").map((note) => note.title)).toEqual(["1 buổi chưa rõ có tập không", "Còn 1 buổi trong tuần"]);
  });

  it("shows results in program order and lifts from old to new", () => {
    const plank: ExerciseSetLog = { day: "2026-11-16", exercise: "plank", session: "strength_a", rir: null, sets: [{ kg: null, amount: 45, at: null }] };
    expect(sessionResult(DAYS[0], [plank, squat("2026-11-16", 60)], [])).toEqual({
      kind: "lifts",
      lifts: [
        { exercise: "back-squat", held: false, perSide: false, sets: [{ kg: 60, amount: 8 }, { kg: 60, amount: 8 }] },
        { exercise: "plank", held: true, perSide: false, sets: [{ kg: null, amount: 45 }] },
      ],
    });
    expect(sessionResult(DAYS[1], [], [{ ...MATCH, distanceKm: 6.45 }])).toEqual({
      kind: "activity",
      stats: [{ value: "6,5", unit: "km" }, { value: "60", unit: "phút" }, { value: "160", unit: "nhịp/phút" }],
    });
    expect(sessionResult(DAYS[0], [], [])).toBeNull();
    const [lift] = liftHistories([squat("2026-11-16", 60), squat("2026-11-09", 55)]);
    expect(lift).toMatchObject({ basis: "max", trend: [{ day: "2026-11-09", value: 70 }, { day: "2026-11-16", value: 76 }] });
  });

  it("does not compare an estimated maximum with a plain weight", () => {
    const long: ExerciseSetLog = { ...squat("2026-11-09", 47.5), sets: [{ kg: 47.5, amount: 14, at: null }] };
    expect(liftHistories([squat("2026-11-16", 60), long])[0]).toMatchObject({ basis: "weight", trend: [{ value: 47.5 }, { value: 60 }] });
  });

  it("leaves out a day of long sets instead of changing the yardstick", () => {
    const long: ExerciseSetLog = { ...squat("2026-11-16", 47.5), sets: [{ kg: 47.5, amount: 14, at: null }] };
    const [lift] = liftHistories([long, squat("2026-11-13", 60), squat("2026-11-09", 55)]);
    expect(lift).toMatchObject({ basis: "max", trend: [{ day: "2026-11-09" }, { day: "2026-11-13" }] });
    expect(lift.logs).toHaveLength(3);
  });

  it("does not estimate a maximum from the plates on one side", () => {
    const bench = (day: string, kg: number): ExerciseSetLog => ({ ...squat(day, kg), exercise: "bench-press" });
    const logs = [bench("2026-11-16", 17.5), bench("2026-11-09", 15)];
    expect(liftHistories(logs)[0]).toMatchObject({ basis: "weight", trend: [{ value: 15 }, { value: 17.5 }] });
    expect(sessionResult(DAYS[0], logs, [])).toMatchObject({ lifts: [{ perSide: true }] });
  });
});
