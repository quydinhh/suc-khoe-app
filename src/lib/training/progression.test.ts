import { describe, expect, it } from "vitest";
import { addDays, weekStart } from "@/lib/dates";
import { SESSIONS } from "@/lib/plan/sessions";
import { cycleOn, type Cycle } from "./cycle";
import { EXERCISE_IDS, type ExerciseId } from "./exercises";
import { formatRest, formatTarget, mainPrescriptions, type Target } from "./guides";
import { LOADS } from "./loads";
import { loggableExercises, loggerSetup } from "./logger-options";
import { liftTargets, suggestFor, usualChoice } from "./next";
import { estimatedMax, formatSets, mainSetsOnly, restsTaken, suggestNext, tonnage, warmupSets, type LoggedSet, type SetLog } from "./progression";
import type { AdviceLevel } from "./readiness";

const DAY = "2026-11-20";
/** The first week of training. */
const CYCLE = cycleOn(DAY, weekStart(DAY));
const SQUAT: Target = { sets: 3, amount: [6, 8] };

const sets = (kg: number | null, ...amounts: number[]): LoggedSet[] => amounts.map((amount) => ({ kg, amount, at: null }));
const log = (day: string, logged: LoggedSet[], rir: number | null = 2): SetLog => ({ day, sets: logged, rir });

function squat(history: SetLog[], level: AdviceLevel | null = "full", day = DAY) {
  return suggestNext({ target: SQUAT, load: LOADS["back-squat"], history, day, level });
}

describe("suggestNext", () => {
  it("asks the owner to find a weight the first time", () => {
    expect(squat([])).toMatchObject({ kind: "first", kg: null, sets: 3, amount: 6, reason: "Chọn mức tạ làm được 8 lần mà vẫn còn dư 2–3 lần." });
    expect(suggestNext({ target: SQUAT, load: LOADS["back-squat"], history: [], day: DAY, level: "full", phase: "light" }).reason).toContain("vẫn còn dư 4 lần");
  });

  it("fills the rep range before adding weight", () => {
    expect(squat([log("2026-11-16", sets(60, 7, 7, 6))])).toMatchObject({ kind: "more", kg: 60, amount: 7 });
    expect(squat([log("2026-11-16", sets(60, 8, 8, 8))])).toMatchObject({ kind: "increase", kg: 65, amount: 6 });
  });

  it("ignores lighter build-up sets", () => {
    expect(squat([log("2026-11-16", [...sets(40, 5), ...sets(60, 8, 8, 8)])])).toMatchObject({ kind: "increase", kg: 65 });
  });

  it("wants every set at the heaviest weight before adding more", () => {
    const next = squat([log("2026-11-16", [...sets(42.5, 11), ...sets(52.5, 11), ...sets(62.5, 11)])]);
    expect(next).toMatchObject({ kind: "more", kg: 62.5, sets: 3, amount: 8 });
    expect(next.reason).toContain("mới có 1 hiệp ở 62,5 kg");
  });

  it("holds the weight when the last set was all out", () => {
    expect(squat([log("2026-11-16", sets(60, 8, 8, 8), 0)])).toMatchObject({ kind: "repeat", kg: 60 });
  });

  it("never jumps more than a tenth", () => {
    // 5 kg would be 12.5% of 40 kg, so it takes the smallest plates instead.
    expect(squat([log("2026-11-16", sets(40, 8, 8, 8))])).toMatchObject({ kind: "increase", kg: 42.5 });
    // Even those are too much at 20 kg: more reps come first.
    expect(squat([log("2026-11-16", sets(20, 8, 8, 8))])).toMatchObject({ kind: "more", kg: 20, amount: 10 });
    expect(squat([log("2026-11-16", sets(20, 10, 10, 10))])).toMatchObject({ kind: "increase", kg: 22.5 });
  });

  it("repeats after one short day and backs off after two", () => {
    const short = log("2026-11-16", sets(60, 6, 5, 4));
    expect(squat([short])).toMatchObject({ kind: "repeat", kg: 60 });
    expect(squat([short, log("2026-11-13", sets(60, 5, 5, 5))])).toMatchObject({ kind: "back_off", kg: 55 });
  });

  it("starts lighter after three weeks away", () => {
    expect(squat([log("2026-10-25", sets(60, 8, 8, 8))])).toMatchObject({ kind: "back_off", kg: 55 });
  });

  it("follows how fresh the owner is today", () => {
    const ready = [log("2026-11-16", sets(60, 8, 8, 8))];
    expect(squat(ready, "steady")).toMatchObject({ kind: "repeat", kg: 60 });
    expect(squat(ready, "reduced")).toMatchObject({ kind: "lighter", kg: 55, sets: 2, reason: "Sáng nay cơ thể còn mệt: bớt một hiệp và giảm tạ." });
    expect(squat(ready, null)).toMatchObject({ kind: "increase", kg: 65 });
  });

  it("adds seconds to a hold and reps to a bodyweight exercise", () => {
    const plank = { target: { sets: 3, amount: [45, 60], unit: "seconds" } as Target, load: LOADS.plank, day: DAY, level: null };
    expect(suggestNext({ ...plank, history: [log("2026-11-16", sets(null, 50, 50, 45), null)] })).toMatchObject({ kg: null, amount: 50 });
    const pushUp = { target: SQUAT, load: LOADS["push-up"], day: DAY, level: null };
    expect(suggestNext({ ...pushUp, history: [log("2026-11-16", sets(null, 8, 8, 8))] })).toMatchObject({ kind: "increase", amount: 9 });
  });
});

describe("light weights, where the smallest step is a big one", () => {
  const curl = (history: SetLog[], level: AdviceLevel | null = "full") =>
    suggestNext({ target: { sets: 3, amount: [10, 12] }, load: LOADS["dumbbell-curl"], history, day: DAY, level });

  it("asks for as many reps as the heavier weight takes", () => {
    // 4 to 5 kg is a quarter more: 10 reps at 5 kg take about 20 at 4 kg, two of them in hand.
    expect(curl([log("2026-11-16", sets(4, 14, 14, 14))])).toMatchObject({ kind: "more", kg: 4, amount: 16, reason: expect.stringContaining("Làm được 18 lần") });
    expect(curl([log("2026-11-16", sets(4, 17, 17, 17))])).toMatchObject({ kind: "more", kg: 4, amount: 18 });
    expect(curl([log("2026-11-16", sets(4, 18, 18, 18))])).toMatchObject({ kind: "increase", kg: 5, amount: 10 });
    expect(curl([log("2026-11-16", sets(1, 30, 30, 30))])).toMatchObject({ kind: "increase", kg: 2 });
    expect(curl([log("2026-11-16", sets(10, 12, 12, 12))])).toMatchObject({ kind: "increase", kg: 11 });
  });

  it("goes down to the nearest weight there is, or not at all", () => {
    expect(curl([log("2026-11-16", sets(12, 12, 12, 12))], "reduced")).toMatchObject({ kg: 11 });
    expect(curl([log("2026-11-16", sets(4, 12, 12, 12))], "reduced")).toMatchObject({ kind: "lighter", kg: 4, sets: 2, reason: "Sáng nay cơ thể còn mệt: bớt một hiệp." });
    const missed = (day: string) => log(day, sets(4, 9, 8, 8));
    expect(curl([missed("2026-11-16"), missed("2026-11-13")])).toMatchObject({ kind: "repeat", kg: 4, reason: expect.stringContaining("giữ mức này") });
  });

  it("never goes below the standard bar", () => {
    expect(squat([log("2026-11-16", sets(20, 8, 8, 8))], "reduced")).toMatchObject({ kind: "lighter", kg: 20 });
    expect(squat([log("2026-09-24", sets(30, 8, 8, 8))])).toMatchObject({ kind: "back_off", kg: 20 });
  });
});

describe("a lift with a bar of unknown weight", () => {
  const bench = (history: SetLog[], level: AdviceLevel | null = "full") =>
    suggestNext({ target: SQUAT, load: LOADS["bench-press"], history, day: DAY, level });

  it("grows by the smallest plate on each side", () => {
    expect(bench([log("2026-11-16", sets(20, 8, 8, 8))])).toMatchObject({ kind: "increase", kg: 21.25, amount: 6 });
  });

  it("judges a jump by everything that moves, not by one side", () => {
    // 1.25 kg is more than a tenth of 10 kg, but not of both sides and the bar.
    expect(bench([log("2026-11-16", sets(10, 8, 8, 8))])).toMatchObject({ kind: "increase", kg: 11.25 });
    expect(bench([log("2026-11-16", sets(5, 8, 8, 8))])).toMatchObject({ kind: "more", kg: 5, amount: 10 });
  });

  it("names the side when it speaks of the weight", () => {
    expect(bench([log("2026-11-16", [...sets(15, 8, 8), ...sets(17.5, 8)])]).reason).toContain("mới có 1 hiệp ở 17,5 kg/bên");
  });

  it("gets lighter down to the empty bar", () => {
    expect(bench([log("2026-11-16", sets(20, 8, 8, 8))], "reduced")).toMatchObject({ kind: "lighter", kg: 17.5 });
    expect(bench([log("2026-11-16", sets(0, 8, 8, 8))], "reduced")).toMatchObject({ kind: "lighter", kg: 0 });
  });
});

describe("coming back", () => {
  const strong = (day: string) => [log(day, sets(100, 8, 8, 8))];

  it("starts lighter the longer the break", () => {
    expect(squat(strong("2026-11-06"))).toMatchObject({ kind: "increase", kg: 105 });
    expect(squat(strong("2026-11-05"))).toMatchObject({ kind: "repeat", kg: 100, reason: expect.stringContaining("hơn 2 tuần") });
    expect(squat(strong("2026-10-29"))).toMatchObject({ kind: "back_off", kg: 90 });
    expect(squat(strong("2026-10-22"))).toMatchObject({ kind: "back_off", kg: 80, sets: 3, amount: 6 });
    expect(squat(strong("2026-09-24"))).toMatchObject({ kind: "back_off", kg: 60 });
  });

  it("does not take the tired morning off the reduced weight again", () => {
    expect(squat(strong("2026-10-22"), "reduced")).toMatchObject({ kind: "lighter", kg: 80, sets: 2 });
  });

  it("knows a break from one exercise from a break from lifting", () => {
    const item = mainPrescriptions("strength_a")[0];
    const history = [{ ...strong("2026-10-15")[0], exercise: item.exercise, session: "strength_a" as const }];
    const context = { history, day: DAY, level: null, cycle: cycleOn(DAY, weekStart("2026-11-09")) };
    expect(suggestFor(item, item.exercise, { ...context, lastLift: "2026-11-18" })).toMatchObject({ kind: "back_off", kg: 90 });
    expect(suggestFor(item, item.exercise, context)).toMatchObject({ kind: "back_off", kg: 80 });
  });
});

describe("a tired day", () => {
  const item = mainPrescriptions("strength_a")[0];
  const on = (day: string, kg: number, ...amounts: number[]) => ({ ...log(day, sets(kg, ...amounts)), exercise: item.exercise, session: "strength_a" as const });
  const usual = on("2026-11-09", 100, 8, 8, 8);
  const suggest = (tired: string[], ...history: ReturnType<typeof on>[]) =>
    suggestFor(item, item.exercise, { history, day: DAY, level: null, cycle: cycleOn(DAY, "2026-11-02"), tired: new Set(tired) });

  it("is no new starting point when less was lifted", () => {
    const easy = on("2026-11-16", 90, 6, 6);
    expect(suggest([], easy, usual)).toMatchObject({ kg: 90 });
    expect(suggest(["2026-11-16"], easy, usual)).toMatchObject({ kg: 105, reason: expect.stringMatching(/^Không tính buổi Thứ Hai 16\/11 vì hôm đó bạn mệt\. /) });
  });

  it("counts when it went as well as ever", () => {
    expect(suggest(["2026-11-16"], on("2026-11-16", 105, 6, 6, 6), usual)).toMatchObject({ kind: "more", kg: 105 });
  });

  it("is all there is to go by at first", () => {
    expect(suggest(["2026-11-16"], on("2026-11-16", 90, 8, 8, 8))).toMatchObject({ kg: 95 });
  });
});

describe("warm-up sets", () => {
  const warmup = (kg: number, amount: number): LoggedSet => ({ kg, amount, at: null, warmup: true });

  it("are left out of the logs that progress is judged by", () => {
    const logs = [{ sets: [warmup(20, 12), ...sets(65, 8, 8)] }, { sets: [warmup(20, 12)] }];
    expect(mainSetsOnly(logs)).toEqual([{ sets: sets(65, 8, 8) }]);
  });

  it("climb from the empty bar in steps that are easy to load", () => {
    expect(warmupSets(95, LOADS["back-squat"])).toEqual([{ kg: 20, amount: 8 }, { kg: 45, amount: 5 }, { kg: 70, amount: 3 }]);
    expect(warmupSets(30, LOADS["front-squat"])).toEqual([{ kg: 20, amount: 8 }]);
    expect(warmupSets(15, LOADS["bench-press"])).toEqual([{ kg: 0, amount: 8 }, { kg: 7.5, amount: 5 }, { kg: 11.25, amount: 3 }]);
    expect(warmupSets(null, LOADS["bench-press"])).toEqual([{ kg: 0, amount: 8 }]);
    expect(warmupSets(20, LOADS["back-squat"])).toEqual([]);
    expect(warmupSets(24, LOADS["dumbbell-bench-press"])).toEqual([{ kg: 12, amount: 5 }, { kg: 18, amount: 3 }]);
    expect(warmupSets(null, LOADS.plank)).toEqual([]);
  });

  it("are proposed again and do not change the suggestion", () => {
    const item = mainPrescriptions("strength_a")[0];
    const last = { ...log("2026-11-16", [warmup(20, 12), ...sets(65, 8, 8, 8)]), exercise: item.exercise, session: "strength_a" as const };
    const [option] = loggerSetup(item, { day: DAY, history: [last], logged: [], level: null, cycle: CYCLE }).options;
    expect(option).toMatchObject({ warmsUp: true, kg: 70, sets: 3, suggested: "70 kg (mỗi bên 25 kg), 3 hiệp × 6 lần" });
    expect(option.last).toBe(formatSets(sets(65, 8, 8, 8), LOADS["back-squat"]));
  });
});

describe("set numbers", () => {
  it("writes sets compactly", () => {
    expect(formatSets(sets(62.5, 8, 8, 7), LOADS["back-squat"])).toBe("62,5\u00a0kg\u00a0×\u00a08, 8, 7");
    expect(formatSets([...sets(50, 8), ...sets(60, 6, 6)], LOADS["back-squat"])).toBe("50\u00a0kg\u00a0×\u00a08\u00a0· 60\u00a0kg\u00a0×\u00a06, 6");
    expect(formatSets(sets(null, 30, 30), LOADS.plank)).toBe("30, 30 giây");
    expect(formatSets(sets(12.5, 8, 8), LOADS["bench-press"])).toBe("12,5\u00a0kg/bên\u00a0×\u00a08, 8");
  });

  it("measures the pause before each set and ignores long gaps", () => {
    const at = (time: string): LoggedSet => ({ kg: 60, amount: 8, at: `2026-11-20T${time}Z` });
    expect(restsTaken([at("10:00:00"), at("10:02:30"), at("11:00:00"), { kg: 60, amount: 8, at: null }])).toEqual([null, 150, null, null]);
  });

  it("estimates strength from sets of up to ten reps", () => {
    expect(estimatedMax(sets(60, 10, 8))).toBe(80);
    expect(estimatedMax(sets(20, 15))).toBeNull();
    expect(tonnage(sets(60, 8, 8), LOADS["back-squat"])).toBe(960);
    expect(estimatedMax(sets(100, 1))).toBe(100);
    // Two reps left after the last set: 8 done, 10 possible.
    expect(estimatedMax(sets(60, 8, 8), 2)).toBe(80);
    expect(estimatedMax(sets(100, 1), 2)).toBe(110);
    // A longer set still counts next to a short one.
    expect(estimatedMax([...sets(60, 5), ...sets(60, 12)])).toBe(80);
    expect(tonnage(sets(20, 10), LOADS["bench-press"])).toBe(400);
    expect(tonnage(sets(20, 10), LOADS["dumbbell-shoulder-press"])).toBe(400);
    expect(tonnage(sets(20, 8), LOADS["bulgarian-split-squat"])).toBe(640);
    expect(tonnage(sets(50, 10), LOADS["lat-pulldown"])).toBe(500);
  });
});

describe("a training cycle", () => {
  const [squat, , , pulldown] = mainPrescriptions("strength_a");
  /** The cycle on `DAY` when that is in the given week of training. */
  const at = (weeks: number): Cycle => cycleOn(DAY, addDays(weekStart(DAY), -7 * (weeks - 1)));
  const done = (exercise: ExerciseId, day: string, kg: number, ...amounts: number[]) => ({ ...log(day, sets(kg, ...amounts)), exercise, session: "strength_a" as const });

  it("works out the weight for a new rep range from the last one", () => {
    const history = [done("back-squat", "2026-11-06", 100, 8, 8, 8)];
    const strength = mainPrescriptions("strength_a", at(6))[0];
    expect(strength.target).toMatchObject({ sets: 4, amount: [4, 6] });
    expect(suggestFor(strength, "back-squat", { history, day: DAY, level: null, cycle: at(6) })).toMatchObject({ kind: "increase", kg: 105, sets: 4, amount: 4 });

    const volume = mainPrescriptions("strength_a", at(11))[0];
    const heavy = [done("back-squat", "2026-11-06", 110, 6, 6, 6, 6)];
    expect(suggestFor(volume, "back-squat", { history: heavy, day: DAY, level: null, cycle: at(11) })).toMatchObject({ kind: "back_off", kg: 97.5, amount: 8 });
  });

  it("goes on as usual within a cycle", () => {
    const history = [done("back-squat", "2026-11-16", 100, 8, 8, 8)];
    expect(suggestFor(squat, "back-squat", { history, day: DAY, level: null, cycle: at(2) })).toMatchObject({ kind: "increase", kg: 105, amount: 6 });
  });

  it("keeps the weight and halves the sets in a light week, then goes on from the week before", () => {
    const light = at(5);
    const [item] = mainPrescriptions("strength_a", light);
    const history = [done("back-squat", "2026-11-13", 100, 8, 8, 8)];
    expect(suggestFor(item, "back-squat", { history, day: DAY, level: null, cycle: light })).toMatchObject({ kind: "lighter", kg: 100, sets: 2, amount: 6 });

    // Two sets last week were the plan, not a setback.
    const after = [done("back-squat", "2026-11-13", 100, 6, 6), done("back-squat", "2026-11-06", 100, 8, 8, 8)];
    const [next] = mainPrescriptions("strength_a", at(6));
    expect(suggestFor(next, "back-squat", { history: after, day: DAY, level: null, cycle: at(6) })).toMatchObject({ kg: 105, sets: 4 });
  });

  it("brings in the next accessory, unless another was picked in this cycle", () => {
    const second = at(7);
    const item = mainPrescriptions("strength_a", second)[3];
    expect(pulldown.exercise).toBe("lat-pulldown");
    expect(item).toMatchObject({ exercise: "close-grip-pulldown", alternatives: [{ exercise: "lat-pulldown" }, { exercise: "pull-up" }] });
    expect(usualChoice(item, { history: [done("lat-pulldown", "2026-11-06", 50, 10)], cycle: second })).toBe("close-grip-pulldown");
    expect(usualChoice(item, { history: [done("pull-up", "2026-11-13", 0, 8)], cycle: second })).toBe("pull-up");
  });
});

describe("targets", () => {
  it("writes targets and rests", () => {
    expect(formatTarget(SQUAT)).toBe("3 × 6–8");
    expect(formatTarget({ sets: [2, 3], amount: [20, 30], unit: "seconds", side: "bên" })).toBe("2–3 × 20–30 giây mỗi bên");
    expect(formatTarget({ sets: 1, amount: 8, side: "chân" })).toBe("8 lần mỗi chân");
    expect(formatRest([120, 180])).toBe("2–3 phút");
    expect(formatRest([60, 90])).toBe("60–90 giây");
  });

  it("knows how to load every exercise", () => {
    expect(Object.keys(LOADS).sort()).toEqual([...EXERCISE_IDS].sort());
  });

  it("lists the lifts done before with the variant used last", () => {
    const history = [{ ...log("2026-11-16", sets(100, 8, 8, 8)), exercise: "leg-press", session: "strength_a" }] as const;
    const [first] = mainPrescriptions("strength_a");
    expect(usualChoice(first, { history, cycle: CYCLE })).toBe("leg-press");
    expect(liftTargets("strength_a", { history, day: DAY, level: "full", cycle: CYCLE })).toMatchObject([{ exercise: "leg-press", suggestion: { kg: 110 } }]);
  });

  it("opens on the variant already logged today", () => {
    const [first] = mainPrescriptions("strength_a");
    const logged = [{ ...log(DAY, sets(50, 6)), exercise: "front-squat", session: "strength_a" }] as const;
    const setup = loggerSetup(first, { day: DAY, history: [], logged, level: null, cycle: CYCLE });
    expect(setup).toMatchObject({ initial: "front-squat", rest: [120, 180] });
    expect(setup.options.map((option) => option.id)).toEqual(["back-squat", "front-squat", "leg-press"]);
  });

  it("can log every exercise of the gym sessions once", () => {
    for (const session of SESSIONS) {
      const ids = loggableExercises(session);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(loggableExercises("strength_b")).toEqual(expect.arrayContaining(["step-up", "standing-calf-raise"]));
  });
});
