import { describe, expect, it } from "vitest";
import { ACTIVITY_KEYS, type ActivityMetrics } from "@/lib/activity-form";
import { dailyNotes, isHardTomorrow, isStrained, unrecovered, weekStats, weekVerdict, type CoachDay, type CoachInput, type ExerciseSetLog } from "./coach";
import { estimateEffort, heartBand, ownEffort, peakHr, planFor, planSimulation, reviewWorkout, type Heart, type Workout } from "./conditioning";
import { cycleOn } from "./cycle";
import { liftHistories } from "./lifts";
import { mainPrescriptions } from "./guides";
import { extraSessions, sessionResult, strengthProgress } from "./results";

/** Nothing known besides the workouts. */
const NO_HEART: Heart = { watchMax: null, ageMax: null, resting: null };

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

  it("believes a peak that another hard session or its own average bears out", () => {
    const peaks = (...values: number[]) => peakHr(values.map((maxHr) => ({ ...MATCH, maxHr })));
    expect(peaks(182)).toBe(182);
    expect(peaks(185, 191, 196)).toBe(196);
    // An average of 160 speaks for a limit of up to 193.
    expect(peaks(190, 188, 225)).toBe(193);
    expect(peaks(225)).toBe(193);
  });

  it("does not lower the limit after an easier match", () => {
    const hard = { ...MATCH, avgHr: 160, maxHr: 190 };
    const light = workout("2026-11-24", "football", { avgHr: 125, maxHr: 150, aerobicEffect: 2, zone3Minutes: 5, zone4Minutes: 1, zone5Minutes: 0 });
    expect(peakHr([light, hard])).toBe(190);
    expect(planFor("zone2", [light, hard], NO_HEART, CYCLE)?.targets[0].value).toBe("122–144");
    expect(reviewWorkout(light, [hard], NO_HEART)[0].text).toContain("66% mức tối đa");
    // On its own the light match does not show how high the heart can go.
    expect(peakHr([light])).toBeNull();
    // Without averages or zones there is no reason to doubt the higher one.
    const bare = (maxHr: number) => workout("2026-11-17", "football", { maxHr });
    expect(peakHr([bare(150), bare(190)])).toBe(190);
  });

  it("does not judge a session by its own peak", () => {
    const first = workout("2026-11-17", "football", { avgHr: 128, maxHr: 150 });
    expect(reviewWorkout(first, [], NO_HEART)).toEqual([]);
    expect(reviewWorkout(workout("2026-11-18", "match_sim", { maxHr: 120, effort: 9 }), [], NO_HEART)).toEqual([]);
  });

  it("says when an easy run was too easy", () => {
    const easy = (avgHr: number) => reviewWorkout(workout("2026-11-18", "zone2", { avgHr }), [MATCH], NO_HEART)[0].text;
    expect(easy(101)).toContain("nhẹ hơn vùng 115–137");
    expect(easy(125)).toContain("đúng vùng nhẹ");
    expect(easy(150)).toContain("cao hơn vùng nhẹ");
  });

  it("tells an easy run apart from one that replaces a match", () => {
    expect(reviewWorkout(EASY_RUN, [MATCH], NO_HEART)).toMatchObject([{ tone: "watch", text: expect.stringContaining("Còn nhẹ so với trận thật") }]);
    expect(reviewWorkout(HARD_RUN, [MATCH], NO_HEART)).toMatchObject([{ tone: "good", text: expect.stringContaining("17 phút") }]);
  });

  it("does not take a missing zone for zero minutes", () => {
    const run = (metrics: Partial<Workout>) => reviewWorkout(workout("2026-11-18", "match_sim", { zone5Minutes: 4, ...metrics }), [MATCH], NO_HEART);
    expect(run({})).toEqual([]);
    expect(run({ zone4Minutes: 9 })[0].text).toContain("13 phút ở ngưỡng lactate trở lên, đủ nặng");
    // The average decides instead, not a short peak.
    expect(run({ avgHr: 165, maxHr: 178 })[0]).toMatchObject({ tone: "good", text: "Cường độ đủ nặng để thay một trận." });
    expect(run({ avgHr: 120, maxHr: 178 })[0]).toMatchObject({ tone: "watch", text: expect.stringContaining("Trung bình 120, còn trận gần nhất là 160.") });
    // A run can beat the match on average and still fall short on hard minutes.
    expect(run({ avgHr: 165, zone3Minutes: 3, zone4Minutes: 3 })[0].text).toBe("Còn nhẹ so với trận thật. Mới 10 phút ở ngưỡng lactate trở lên.");
    expect(reviewWorkout({ ...MATCH, zone3Minutes: null }, [], NO_HEART).map(({ text }) => text)).toEqual(["Ít nhất 22 phút ở ngưỡng lactate trở lên."]);
  });

  it("speeds up an easy run, then turns to long intervals once it is hard enough", () => {
    expect(planSimulation([MATCH, EASY_RUN], NO_HEART, CYCLE)).toMatchObject({ kind: "bursts", burst: 10 });
    expect(planSimulation([MATCH, HARD_RUN], NO_HEART, CYCLE).kind).toBe("long");
    expect(planFor("match_sim", [MATCH, EASY_RUN], NO_HEART, CYCLE)?.targets[0]).toEqual({ label: "Chạy nhanh", value: "10 km/h" });
  });

  it("takes easy running and match targets from the peak", () => {
    expect(planFor("zone2", [MATCH], NO_HEART, CYCLE)?.targets[0].value).toBe("115–137");
    expect(planFor("football", [MATCH], NO_HEART, CYCLE)?.targets).toHaveLength(3);
    expect(planFor("zone2", [], NO_HEART, CYCLE)).toMatchObject({ title: "35 phút nhẹ", targets: [] });
  });
});

const DAYS: CoachDay[] = [
  { day: "2026-11-16", session: "strength_a", busy: false, done: true },
  { day: "2026-11-17", session: "football", busy: false, done: true },
  { day: "2026-11-18", session: "rest", busy: false, done: false },
  { day: "2026-11-19", session: "football", busy: false, done: false },
  { day: "2026-11-20", session: "strength_b", busy: false, done: false },
];

const input = (values: Partial<CoachInput>): CoachInput => ({ day: "2026-11-18", time: "09:00", days: DAYS, nights: [], workouts: [], heart: NO_HEART, logs: [], increases: [], ...values });
const titles = (values: Partial<CoachInput>) => dailyNotes(input(values)).map((note) => note.title);

describe("dailyNotes", () => {
  it("asks for the numbers of finished sessions, but not once they are in", () => {
    expect(titles({})).toEqual(["Ghi lại Strength A Thứ Hai 16/11", "Gửi ảnh đá banh hôm qua"]);
    expect(titles({ logs: [squat("2026-11-16", 60)], workouts: [MATCH] })).toEqual([expect.stringContaining("Nhận xét đá banh")]);
  });

  it("warns before a hard session within two days of a match", () => {
    expect(unrecovered([MATCH], NO_HEART, "2026-11-19", "09:00", "football")).toBe(MATCH);
    expect(unrecovered([MATCH], NO_HEART, "2026-11-20", "09:00", "strength_b")).toBeNull();
    // Today's own match is not what the legs still feel.
    const today = { ...MATCH, day: "2026-11-19", startTime: "07:00" };
    expect(unrecovered([today, MATCH], NO_HEART, "2026-11-19", "12:00", "football")).toBe(MATCH);
    // But it is before lifting in the evening.
    expect(unrecovered([today, MATCH], NO_HEART, "2026-11-19", "18:00", "strength_b")).toBe(today);
    const evening = { day: "2026-11-19", time: "18:00", days: [{ day: "2026-11-19", session: "match_sim" as const, busy: false, done: false }] };
    expect(titles({ ...evening, workouts: [today] })[0]).toBe("Chân chưa hồi hết sau đá banh hôm nay");
    expect(titles({ day: "2026-11-19", workouts: [MATCH], logs: [squat("2026-11-16", 60)] })[0]).toBe("Chân chưa hồi hết sau đá banh Thứ Ba 17/11");
  });

  it("leaves heavy legs to the advice when lifting is planned", () => {
    const evening = (session: "strength_a" | "match_sim"): Partial<CoachInput> => ({ days: [{ day: "2026-11-18", session, busy: false, done: false }], workouts: [MATCH] });
    expect(titles(evening("match_sim"))[0]).toBe("Chân chưa hồi hết sau đá banh Thứ Ba 17/11");
    expect(titles(evening("strength_a"))).toEqual([expect.stringContaining("Nhận xét đá banh")]);
  });

  it("sees a hard day ahead unless it was called off", () => {
    expect(isHardTomorrow("2026-11-16", DAYS)).toBe(true);
    expect(isHardTomorrow("2026-11-17", DAYS)).toBe(false);
    expect(isHardTomorrow("2026-11-19", DAYS)).toBe(false);
    expect(isHardTomorrow("2026-11-16", [{ day: "2026-11-17", session: "football", busy: true }])).toBe(false);
  });

  it("does not count an easy run as a match", () => {
    const ran = (metrics: Partial<Workout>) => unrecovered([{ ...EASY_RUN, day: "2026-11-18", ...metrics }, MATCH], NO_HEART, "2026-11-19", "09:00", "strength_b");
    // The match of the day before is still found behind it.
    expect(ran({})).toBe(MATCH);
    expect(ran({ effort: 9 })).toMatchObject({ session: "match_sim" });
    expect(ran({ zone3Minutes: 8, zone4Minutes: 9 })).toMatchObject({ session: "match_sim" });
    // Nothing known about it: better to be careful.
    expect(ran({ avgHr: null, zone4Minutes: null })).toMatchObject({ session: "match_sim" });
  });

  it("counts an easy session or another sport once its numbers show a match", () => {
    const sport = (metrics: Partial<Workout>) => unrecovered([workout("2026-11-18", "zone2", { avgHr: 150, zone3Minutes: 4, zone4Minutes: 7, zone5Minutes: 0, ...metrics })], NO_HEART, "2026-11-19", "09:00", "football");
    expect(sport({})).toBeNull();
    expect(sport({ zone3Minutes: 5 })).toMatchObject({ session: "zone2" });
    expect(sport({ effort: 9 })).toMatchObject({ session: "zone2" });
    // Without zones there is nothing to say that it was not easy.
    expect(sport({ zone3Minutes: null, zone4Minutes: null, zone5Minutes: null })).toBeNull();
    // The owner felt it was light, so the watch must have got the pulse wrong.
    expect(sport({ zone4Minutes: 40, effort: 3 })).toBeNull();
    const hard = workout("2026-11-18", "zone2", { avgHr: 165, zone3Minutes: 20, zone4Minutes: 25, zone5Minutes: 2 });
    expect(reviewWorkout(hard, [MATCH], NO_HEART)[0]).toEqual({ tone: "watch", text: "Nặng gần bằng một trận nên được tính là buổi nặng." });
    expect(titles({ day: "2026-11-19", days: [{ day: "2026-11-19", session: "football", busy: false, done: false }], workouts: [hard] })[0]).toBe("Chân chưa hồi hết sau buổi nặng Thứ Tư 18/11");
  });

  it("finds two hard days in a row in the plan or beside it", () => {
    const row = (day: string, session: CoachDay["session"], done = true): CoachDay => ({ day, session, busy: false, done });
    const strained = (days: CoachDay[], workouts: Workout[] = [], logs: ExerciseSetLog[] = []) => isStrained("2026-11-19", days, logs, workouts, NO_HEART);
    const matchDay = row("2026-11-17", "football");
    expect(strained([matchDay, row("2026-11-18", "strength_b")])).toBe(true);
    expect(strained([matchDay, row("2026-11-18", "strength_b", false)])).toBe(false);
    expect(strained([matchDay, row("2026-11-18", "zone2")])).toBe(false);
    expect(strained([row("2026-11-16", "football"), row("2026-11-18", "strength_b")])).toBe(false);
    // Recorded beside the plan: a match instead of lifting, a lift on a free day, another sport as hard as a match.
    const played = { ...MATCH, day: "2026-11-18" };
    expect(strained([matchDay, row("2026-11-18", "strength_b", false)], [played])).toBe(true);
    expect(strained([matchDay], [], [squat("2026-11-18", 60)])).toBe(true);
    expect(strained([matchDay, row("2026-11-18", "zone2")], [{ ...played, session: "zone2" }])).toBe(true);
  });

  it("notices short nights", () => {
    const nights = ["2026-11-16", "2026-11-17", "2026-11-18"].map((day) => ({ day, sleepMinutes: 360 }));
    expect(titles({ nights, days: [] })).toEqual(["Bạn đang thiếu ngủ"]);
    expect(dailyNotes(input({ nights: nights.slice(1), days: [] }))[0].text).toContain("Trung bình 2 đêm gần đây là 6 giờ, cần ít nhất 7 giờ.");
    expect(titles({ nights: nights.map((night) => ({ ...night, sleepMinutes: 450 })), days: [] })).toEqual([]);
  });

  it("announces heavier lifts on the day they are due", () => {
    expect(titles({ day: "2026-11-20", days: DAYS.slice(-1), increases: ["Hip Thrust"] })).toEqual(["Hôm nay tăng một bài"]);
  });
});

describe("how hard a session was", () => {
  const rated = (metrics: Partial<Workout>) => estimateEffort(workout("2026-11-18", "zone2", { durationMinutes: 45, zone1Minutes: 0, zone2Minutes: 0, zone3Minutes: 0, zone4Minutes: 0, zone5Minutes: 0, ...metrics }));

  it("goes by the minutes in the higher zones", () => {
    expect(rated({})).toBe(3);
    expect(rated({ zone1Minutes: 40, zone2Minutes: 3 })).toBe(3);
    expect(rated({ zone1Minutes: 20, zone2Minutes: 11, zone3Minutes: 1 })).toBe(5);
    expect(rated({ zone2Minutes: 20, zone3Minutes: 7, zone4Minutes: 4 })).toBe(5);
    expect(rated({ zone3Minutes: 7, zone4Minutes: 5 })).toBe(7);
  });

  it("needs a third of a short session", () => {
    expect(rated({ durationMinutes: 12, zone4Minutes: 4 })).toBe(7);
    expect(rated({ durationMinutes: 15, zone2Minutes: 5 })).toBe(5);
    expect(rated({ durationMinutes: 15, zone2Minutes: 4 })).toBe(3);
  });

  it("stops at hard, which leaves the rules for very hard sessions to the owner", () => {
    expect(rated({ durationMinutes: 90, zone4Minutes: 40, zone5Minutes: 40 })).toBe(7);
  });

  it("says nothing when a missing zone could change it", () => {
    expect(estimateEffort(MATCH)).toBe(7);
    expect(rated({ zone4Minutes: null })).toBeNull();
    expect(rated({ zone2Minutes: null })).toBeNull();
    expect(rated({ zone2Minutes: null, zone3Minutes: 12 })).toBe(7);
    expect(estimateEffort(workout("2026-11-18", "football"))).toBeNull();
  });

  it("tells the owner's answer from an estimate", () => {
    expect(ownEffort({ ...MATCH, effort: 7 })).toBeNull();
    expect(ownEffort({ ...MATCH, effort: 9 })).toBe(9);
    expect(ownEffort({ ...workout("2026-11-18", "football"), effort: 5 })).toBe(5);
  });
});

describe("week numbers", () => {
  it("sums what was done within the week only", () => {
    const stats = weekStats(DAYS, [squat("2026-11-16", 60), squat("2026-11-09", 55)], [MATCH, EASY_RUN]);
    expect(stats).toEqual({
      planned: 4,
      done: 2,
      extra: 0,
      tonnage: 960,
      barLeftOut: false,
      workouts: { total: 1, withZones: 1, withCalories: 0 },
      hardMinutes: 32,
      calories: 0,
    });
  });

  it("tells how much of the week the sums are based on", () => {
    const run = workout("2026-11-20", "match_sim", { calories: 500, zone4Minutes: 9 });
    const bench: ExerciseSetLog = { ...squat("2026-11-16", 20), exercise: "bench-press" };
    const ticked = [...DAYS.slice(0, 3), { ...DAYS[3], done: true }];
    const week = [...ticked, { ...DAYS[4], session: "match_sim" as const, done: true }];
    // A match with zones, one that was only ticked off, and a run with calories but not all zones.
    expect(weekStats(week, [bench], [run, MATCH])).toMatchObject({ barLeftOut: true, workouts: { total: 3, withZones: 1, withCalories: 1 }, hardMinutes: 41, calories: 500 });
  });

  it("counts the sessions it praises", () => {
    const week = (["strength_a", "football", "strength_b", "match_sim", "strength_a"] as const).map((session, index) => ({ day: `2026-11-${16 + index}`, session, busy: false, done: true }));
    expect(weekVerdict(week, "2026-11-20")).toMatchObject([{ text: "3 buổi tạ, 2 buổi cường độ cao." }]);
  });

  it("points out open days", () => {
    expect(weekVerdict(DAYS, "2026-11-20").map((note) => note.title)).toEqual(["1 buổi chưa rõ có tập không", "Còn 1 buổi trong tuần"]);
  });

  it("does not ask about a match that another run took the place of", () => {
    const match: CoachDay = { day: "2026-11-17", session: "football", done: false, busy: false };
    const lift: CoachDay = { day: "2026-11-18", session: "strength_a", done: false, busy: false };
    const run = (day: string) => workout(day, "match_sim");
    const open = (days: CoachDay[], workouts: Workout[]) => weekVerdict(days, "2026-11-20", workouts).map((note) => note.title);
    expect(open([match], [])).toEqual(["1 buổi chưa rõ có tập không"]);
    expect(open([match], [run("2026-11-17")])).toEqual([]);
    expect(open([match], [run("2026-11-18")])).toEqual(["1 buổi chưa rõ có tập không"]);
    // Both fit in a day, so the lift may still have been done.
    expect(open([lift], [run("2026-11-18")])).toEqual(["1 buổi chưa rõ có tập không"]);
  });

  it("tells a session under way from a finished one", () => {
    const at = (time: string) => `2026-11-16T${time}:00.000Z`;
    const now = Date.parse(at("11:00"));
    const program = mainPrescriptions("strength_a", CYCLE);
    const lift = (exercise: ExerciseSetLog["exercise"], time: string | null): ExerciseSetLog => ({ ...squat("2026-11-16", 60), exercise, sets: [{ kg: 60, amount: 8, at: time && at(time) }] });
    const progress = (...logs: ExerciseSetLog[]) => strengthProgress(DAYS[0], logs, CYCLE, now);
    expect(progress()).toBeNull();
    expect(strengthProgress(DAYS[1], [lift("back-squat", "10:58")], CYCLE, now)).toBeNull();
    expect(progress(lift("back-squat", "10:58"))).toEqual({ lifts: 1, sets: 1, planned: program.length, left: program.length - 1 });
    // The other lifts were left out: nobody rests for an hour. A session filled in afterwards has no times.
    expect(progress(lift("back-squat", "10:00"))?.left).toBe(0);
    expect(progress(lift("back-squat", null))?.left).toBe(0);
    // An alternative stands in for its lift, and one more lift does not make up for one that is open.
    const [first, ...rest] = program;
    const swapped = first.alternatives?.[0]?.exercise ?? first.exercise;
    expect(progress(lift(swapped, "10:50"), ...rest.map(({ exercise }) => lift(exercise, "10:55")))?.left).toBe(0);
    expect(progress(lift("hip-thrust", "10:58"), lift(first.exercise, "10:50"))?.left).toBe(program.length - 1 - Number(program.some(({ exercise }) => exercise === "hip-thrust")));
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
      stats: [{ value: "6,45", unit: "km" }, { value: "60", unit: "phút" }, { value: "160", unit: "nhịp/phút" }],
    });
    expect(sessionResult(DAYS[0], [], [])).toBeNull();
    expect(extraSessions(DAYS[1], [squat(DAYS[1].day, 60)], [{ ...MATCH, distanceKm: 6.45 }])).toEqual([{ session: "strength_a", text: "1 bài" }]);
    expect(extraSessions({ ...DAYS[1], session: "strength_a" }, [], [{ ...MATCH, distanceKm: 6.45 }])).toEqual([{ session: "football", text: "6,45 km · 60 phút · 160 nhịp/phút" }]);
    const [lift] = liftHistories([squat("2026-11-16", 60), squat("2026-11-09", 55)]);
    expect(lift).toMatchObject({ basis: "max", trend: [{ day: "2026-11-09", value: 73 }, { day: "2026-11-16", value: 80 }] });
    // Without reps left on one of the days, none of them count.
    const [mixed] = liftHistories([squat("2026-11-16", 60), { ...squat("2026-11-09", 55), rir: null }]);
    expect(mixed.trend).toEqual([{ day: "2026-11-09", value: 70 }, { day: "2026-11-16", value: 76 }]);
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
