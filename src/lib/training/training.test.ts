import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SESSIONS, type Session } from "@/lib/plan/sessions";
import { cycleOn } from "./cycle";
import { EXERCISE_IDS } from "./exercises";
import { alternativesTo, GUIDES, mainExercises, summarizeWeek } from "./guides";
import { morningState, painDays, readinessBand, tiredDays, trainingAdvice, type Feeling, type MorningState } from "./readiness";

/** The first week of training. */
const CYCLE = cycleOn("2026-11-16", "2026-11-16");

describe("exercise library", () => {
  it("has every picture of every exercise and no unused ones", () => {
    // The coach page lists the ones it shows in its PIC table; some are only used there.
    const coachPictures = readFileSync("public/coach/app.js", "utf8").match(/const PIC=\{(.+?)\}/)?.[1].match(/(?<=')[\w-]+(?=')/g);
    expect(coachPictures).toHaveLength(26);
    const ids = new Set([...EXERCISE_IDS, ...(coachPictures ?? [])]);
    const expected = [...ids].flatMap((id) => [`/exercises/${id}.webp`, `/exercises/${id}-still.webp`, `/exercises/${id}-thumb.webp`]);
    const files = readdirSync("public/exercises").map((name) => `/exercises/${name}`);
    expect(files.sort()).toEqual(expected.sort());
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

  it("names what can stand in for an exercise once, and nothing for one that has no stand-in", () => {
    expect(alternativesTo("back-squat").map((a) => a.exercise)).toEqual(["front-squat", "leg-press"]);
    for (const id of EXERCISE_IDS) {
      const others = alternativesTo(id).map((a) => a.exercise);
      expect(new Set(others).size).toBe(others.length);
    }
    expect(alternativesTo("front-squat")).toEqual([]);
  });

  it("keeps the owner's two gym programs complete and in order", () => {
    expect(mainExercises("strength_a", CYCLE)).toEqual([
      "back-squat",
      "bench-press",
      "romanian-deadlift",
      "lat-pulldown",
      "dumbbell-curl",
      "triceps-pushdown",
      "plank",
    ]);
    expect(mainExercises("strength_b", CYCLE)).toEqual([
      "bulgarian-split-squat",
      "hip-thrust",
      "dumbbell-shoulder-press",
      "seated-cable-row",
      "hammer-curl",
      "overhead-cable-triceps",
      "copenhagen-plank",
      "standing-calf-raise",
    ]);
    expect(mainExercises("zone2", CYCLE)).toEqual([]);
  });

  it("sums a week without counting rest days", () => {
    const summary = summarizeWeek(
      [
        { session: "strength_a", done: true },
        { session: "football", done: false },
        { session: "rest", done: false },
        { session: "zone2", done: false },
      ],
      CYCLE,
    );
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
  const advise = (session: Session, morning: MorningState, light = false) => trainingAdvice(session, morning, light);
  const none: MorningState = { readiness: null, sleepMinutes: null, feeling: null, strained: false, heavyLegs: false, hardTomorrow: false, unusual: false, painDays: 0, illness: null };

  it("stays silent without any input and on rest days", () => {
    expect(advise("strength_a", none)).toBeNull();
    expect(advise("rest", { ...none, readiness: 95 })).toBeNull();
  });

  it("follows the readiness score", () => {
    const level = (readiness: number) => advise("strength_a", { ...none, readiness })?.level;
    expect([85, 75, 65, 40].map(level)).toEqual(["full", "steady", "reduced", "recover"]);
  });

  it("asks for no more than the light week does", () => {
    const text = (session: Session, readiness: number) => advise(session, { ...none, readiness }, true)?.text;
    // The guide of that week stops four short, so nothing here may allow two or three.
    expect([95, 75].map((readiness) => text("strength_a", readiness))).toEqual(Array(2).fill("Tuần nhẹ: dừng khi còn làm thêm được 4 lần."));
    expect([95, 75].map((readiness) => text("match_sim", readiness))).toEqual(Array(2).fill("Tuần nhẹ: chạy nửa bài, giữ tốc độ cũ."));
    // A bad morning still lowers the day further, and matches and easy runs are the same every week.
    for (const [session, readiness] of [["strength_b", 65], ["match_sim", 40], ["football", 95], ["zone2", 95]] as const) {
      expect(advise(session, { ...none, readiness }, true)).toEqual(advise(session, { ...none, readiness }));
    }
  });

  it("lets the owner lower the day when the numbers miss something", () => {
    const level = (readiness: number | null, feeling: Feeling) => advise("strength_a", { ...none, readiness, feeling })?.level;
    expect(level(85, "tired")).toBe("reduced");
    expect(level(65, "tired")).toBe("recover");
    expect(level(null, "tired")).toBe("reduced");
    expect(level(95, "pain")).toBe("recover");
  });

  it("rules training out while ill, whatever the numbers say", () => {
    const ill = (days: number) => advise("football", { ...none, readiness: 95, feeling: "sick", illness: { days, back: null } });
    expect(ill(1)).toMatchObject({ level: "recover", title: "Nghỉ hẳn khi đang ốm", instead: "rest" });
    expect(ill(7)?.warning).not.toContain("nên đi khám");
    expect(ill(8)?.warning).toContain("Đã ốm 8 ngày, nên đi khám.");
  });

  it("starts again with an easy session, then lifting, then a match", () => {
    const after = (session: Session, back: number) => advise(session, { ...none, readiness: 95, illness: { days: 4, back } });
    expect([1, 2, 3].map((back) => after("football", back)?.level)).toEqual(["recover", "recover", "reduced"]);
    expect([1, 2, 3].map((back) => after("strength_a", back)?.level)).toEqual(["recover", "reduced", "reduced"]);
    expect([1, 2, 3].map((back) => after("zone2", back)?.level)).toEqual(["reduced", "reduced", "reduced"]);
    expect(after("strength_a", 1)?.instead).toBe("zone2");
    expect(after("strength_a", 2)?.reason).toBe("Tập nhẹ sau ốm, ngày 2/4 · Sẵn sàng 95");
    expect(advise("strength_a", { ...none, readiness: 40, illness: { days: 4, back: 3 } })?.level).toBe("recover");
  });

  it("holds the weights after two hard days in a row", () => {
    expect(advise("strength_a", { ...none, readiness: 90, strained: true })?.level).toBe("steady");
    expect(advise("strength_a", { ...none, readiness: 65, strained: true })?.level).toBe("reduced");
  });

  it("says what the level is based on", () => {
    const advice = advise("strength_a", { readiness: 82, sleepMinutes: 450, feeling: "pain", strained: true, heavyLegs: true, hardTomorrow: true, unusual: true, painDays: 1, illness: null });
    expect(advice?.reason).toBe("Bạn đang đau · Sẵn sàng 82 · Ngủ 7 giờ 30 phút · Hai ngày liền tập nặng");
    expect(advice?.warning).toContain("đi khám");
    expect(advise("strength_a", { ...none, readiness: 82 })?.warning).toBeNull();
  });

  it("holds back after a night of six hours or less", () => {
    expect(advise("strength_a", { ...none, readiness: 90, sleepMinutes: 350 })?.level).toBe("steady");
    expect(advise("strength_a", { ...none, readiness: 90, sleepMinutes: 380 })?.level).toBe("full");
    expect(advise("strength_a", { ...none, sleepMinutes: 350 })?.level).toBe("steady");
    expect(advise("strength_a", { ...none, sleepMinutes: 440 })?.level).toBe("full");
  });

  it("holds back further the shorter the night", () => {
    const level = (sleepMinutes: number) => advise("strength_a", { ...none, readiness: 95, sleepMinutes })?.level;
    expect([361, 360, 300, 299, 240, 239].map(level)).toEqual(["full", "steady", "steady", "reduced", "reduced", "recover"]);
  });

  it("holds the weights when HRV and pulse are both off and there is no score", () => {
    const off = { ...none, unusual: true };
    expect(advise("strength_a", off)).toMatchObject({ level: "steady", reason: "HRV thấp và nhịp tim nghỉ cao hơn thường lệ" });
    // The score already has both of them in it.
    expect(advise("strength_a", { ...off, readiness: 85 })).toMatchObject({ level: "full", reason: "Sẵn sàng 85" });
    // Never lower than that by itself, and no lower on top of something else.
    expect(advise("strength_a", { ...off, sleepMinutes: 350 })?.level).toBe("steady");
    expect(advise("strength_a", { ...off, feeling: "tired" })?.level).toBe("reduced");
  });

  it("spares heavy legs in a match or run, not in the gym", () => {
    const heavy = { ...none, readiness: 90, heavyLegs: true };
    expect(advise("football", heavy)).toMatchObject({ level: "steady", reason: "Sẵn sàng 90 · Chân chưa hồi hết" });
    expect(advise("match_sim", { ...none, heavyLegs: true })).toMatchObject({ level: "steady", text: "Chạy đủ bài, không tăng tốc." });
    expect(advise("match_sim", { ...heavy, readiness: 65 })?.level).toBe("reduced");
    // Lifting keeps its level, so more weight is not ruled out.
    expect(advise("strength_b", heavy)?.level).toBe("full");
  });

  it("leaves more reps with leg exercises next to a hard day, and says why", () => {
    const heavy = { ...none, readiness: 90, heavyLegs: true };
    const ahead = { ...none, readiness: 90, hardTomorrow: true };
    expect(advise("strength_b", heavy)).toMatchObject({ text: "Mỗi hiệp dừng khi còn làm thêm được 2–3 lần, bài chân 3 lần.", reason: "Sẵn sàng 90 · Chân chưa hồi hết" });
    expect(advise("strength_a", ahead)).toMatchObject({ level: "full", text: "Mỗi hiệp dừng khi còn làm thêm được 2–3 lần, bài chân 3 lần.", reason: "Sẵn sàng 90 · Mai có buổi nặng" });
    expect(advise("strength_a", { ...ahead, readiness: 65 })?.text).toBe("Đã bớt một hiệp và 10% tạ mỗi bài. Bỏ phần bổ trợ. Bài chân dừng khi còn 3 lần.");
    // A steady day stops at three with every lift, and a day to leave out has no legs to spare.
    expect(advise("strength_a", { ...ahead, readiness: 75 })?.text).toBe("Giữ mức tạ lần trước, dừng khi còn 3 lần.");
    expect(advise("strength_a", { ...ahead, readiness: 40 })).toEqual(advise("strength_a", { ...none, readiness: 40 }));
    // Known before this morning's numbers are in.
    expect(advise("strength_a", { ...none, hardTomorrow: true })).toMatchObject({ level: "full", title: "Giữ sức cho chân", text: "Bài chân dừng khi còn làm thêm được 3 lần.", reason: "Mai có buổi nặng" });
    // The light week leaves four with everything.
    for (const state of [heavy, ahead, { ...none, heavyLegs: true }]) expect(advise("strength_a", state, true)).toEqual(advise("strength_a", { ...none, readiness: state.readiness }, true));
    // Only lifting has reps to leave.
    for (const session of ["football", "match_sim", "zone2"] as const) expect(advise(session, ahead)).toEqual(advise(session, { ...none, readiness: 90 }));
  });

  it("offers an easy day only for sessions the planner can move", () => {
    expect(advise("strength_b", { ...none, readiness: 50 })?.instead).toBe("zone2");
    expect(advise("match_sim", { ...none, readiness: 50 })?.instead).toBe("zone2");
    expect(advise("football", { ...none, readiness: 50 })?.instead).toBe("rest");
    expect(advise("zone2", { ...none, readiness: 50 })?.instead).toBeNull();
  });
});

describe("morningState", () => {
  const fresh = { strained: false, heavyLegs: false, hardTomorrow: false, unusual: false };

  it("works without a check-in", () => {
    expect(morningState("2026-01-08", [], fresh)).toEqual({ readiness: null, sleepMinutes: null, feeling: null, painDays: 0, illness: null, ...fresh });
  });

  it("counts how long the pain lasts, over a day without a word", () => {
    const pain = (...days: number[]) => days.map((day) => ({ day: `2026-01-0${day}`, feeling: "pain" as const }));
    expect(painDays("2026-01-08", pain(8))).toBe(1);
    expect(painDays("2026-01-08", pain(5, 6, 7, 8))).toBe(4);
    // A rest day has no buttons to press.
    expect(painDays("2026-01-08", pain(5, 7, 8))).toBe(4);
    expect(painDays("2026-01-08", pain(4, 5, 8))).toBe(1);
    expect(painDays("2026-01-08", pain(5, 6, 7))).toBe(0);
    expect(painDays("2026-01-08", [...pain(6, 8), { day: "2026-01-07", feeling: "tired" }])).toBe(3);
  });

  it("sends the owner to a doctor on the fourth day of pain", () => {
    const warning = (days: number) => trainingAdvice("strength_a", { readiness: 90, sleepMinutes: 450, feeling: "pain", strained: false, heavyLegs: false, hardTomorrow: false, unusual: false, painDays: days, illness: null }, false)?.warning;
    expect(warning(3)).toBe("Tránh bài làm chỗ đau nặng hơn. Sưng to hoặc không trụ được chân thì đi khám ngay.");
    expect(warning(4)).toBe("Đã đau 4 ngày, nên đi khám. Tránh bài làm chỗ đau nặng hơn.");
  });

  it("finds the days that called for less", () => {
    const day = (date: string, values: Partial<{ readiness: number; sleepMinutes: number; feeling: Feeling }>) => ({ day: date, readiness: null, sleepMinutes: null, feeling: null, ...values });
    const days = [day("2026-01-05", { readiness: 65 }), day("2026-01-06", { readiness: 75 }), day("2026-01-07", { sleepMinutes: 200 }), day("2026-01-08", { feeling: "tired" }), day("2026-01-09", {})];
    expect([...tiredDays(days)]).toEqual(["2026-01-05", "2026-01-07", "2026-01-08"]);
  });
});
