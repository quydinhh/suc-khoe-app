import { describe, expect, it } from "vitest";
import { planDays, trainingFor, weekNotes, type PlanDayInput, type PlanInput } from "./planner";
import type { Session } from "./sessions";

const MON = 0, TUE = 1, WED = 2, THU = 3, FRI = 4, SAT = 5, SUN = 6;

function week(overrides: Partial<Record<number, Partial<PlanDayInput>>> = {}): PlanDayInput[] {
  return Array.from({ length: 7 }, (_, i) => ({
    football: false,
    coach: false,
    busy: false,
    locked: null,
    ...overrides[i],
  }));
}

function plan(days: PlanDayInput[], extra: Partial<Omit<PlanInput, "days">> = {}) {
  const sessions = planDays({ days, coachDayMode: "normal", before: [], ...extra });
  return { sessions, notes: weekNotes(sessions, extra.before?.at(-1) ?? null) };
}

const TWO_MATCHES = { [TUE]: { football: true }, [THU]: { football: true } };

/** A week with nothing special in it: no match until the owner picks one. */
const USUAL: Session[] = ["strength_a", "match_sim", "rest", "match_sim", "strength_b", "zone2", "rest"];

describe("planDays", () => {
  it("returns the usual week when nothing special is going on", () => {
    expect(plan(week()).sessions).toEqual(USUAL);
  });

  it("keeps the day before a match free of strength and hard runs", () => {
    const eves = (matches: number[]) => {
      const { sessions } = plan([...week(Object.fromEntries(matches.map((day) => [day, { football: true }]))), ...week(), ...week(), ...week()], { before: USUAL });
      return matches.filter((day) => day > 0).map((day) => sessions[day - 1]);
    };
    for (const matches of [[TUE], [WED], [THU], [FRI], [SAT], [SUN], [WED, FRI], [WED, SAT], [TUE, FRI]]) {
      for (const eve of eves(matches)) expect(["zone2", "rest"]).toContain(eve);
    }
  });

  it("does not follow a match and a lift with a hard run", () => {
    const { sessions } = plan([...week({ [MON]: { busy: true }, [TUE]: { coach: true }, [WED]: { football: true } }), ...week(), ...week(), ...week()], {
      coachDayMode: "none",
      before: ["strength_b", "match_sim", "rest", "match_sim", "strength_a", "rest", "zone2"],
    });
    expect(sessions.slice(0, 7)).toEqual(["rest", "rest", "football", "strength_b", "zone2", "match_sim", "strength_a"]);
  });

  it("counts a match played on top of a lift as one of the week's hard sessions", () => {
    const hard = (days: Session[]) => days.filter((session) => session === "football" || session === "match_sim").length;
    const lifted = { [TUE]: { football: true, locked: "strength_b" as const } };
    const alone = plan(week({ [MON]: { locked: "strength_a" }, ...lifted }));
    const both = plan(week({ [MON]: { locked: "strength_a" }, [TUE]: { ...lifted[TUE], intenseToo: true } }));
    expect(hard(both.sessions)).toBeLessThan(hard(alone.sessions));
  });

  it("moves a session off a busy day instead of dropping it", () => {
    const result = plan(week({ ...TWO_MATCHES, [MON]: { busy: true } }));
    expect(result.sessions[MON]).toBe("rest");
    expect(result.sessions).toContain("strength_a");
    expect(result.sessions).toContain("strength_b");
    expect(result.sessions[TUE]).toBe("football");
    expect(result.sessions[THU]).toBe("football");
  });

  it("re-plans only the rest of the week when a day is called off mid-week", () => {
    const result = plan(
      week({
        [MON]: { locked: "strength_a" },
        [TUE]: { football: true, locked: "football" },
        [WED]: { locked: "rest" },
        [THU]: { football: true, locked: "football" },
        [FRI]: { busy: true },
      }),
    );
    expect(result.sessions.slice(0, 5)).toEqual(["strength_a", "football", "rest", "football", "rest"]);
    expect(result.sessions.slice(5).sort()).toEqual(["strength_b", "zone2"]);
  });

  it("follows matches wherever they land and adds no extra run", () => {
    const result = plan(week({ [MON]: { football: true }, [WED]: { football: true } }));
    expect(result.sessions[MON]).toBe("football");
    expect(result.sessions[WED]).toBe("football");
    expect(result.sessions).not.toContain("match_sim");
    const a = result.sessions.indexOf("strength_a");
    const b = result.sessions.indexOf("strength_b");
    expect(a).toBeGreaterThanOrEqual(0);
    expect(b).toBeGreaterThanOrEqual(0);
    expect(Math.abs(a - b)).toBeGreaterThanOrEqual(2);
  });

  it("keeps three matches and still fits both strength sessions", () => {
    const result = plan(week({ [MON]: { football: true }, [WED]: { football: true }, [SAT]: { football: true } }));
    expect(result.sessions.filter((s) => s === "football")).toHaveLength(3);
    expect(result.sessions).not.toContain("match_sim");
    expect(result.sessions).toContain("strength_a");
    expect(result.sessions).toContain("strength_b");
  });

  it("leaves coaching days alone in normal mode", () => {
    const coach = { [MON]: { coach: true }, [WED]: { coach: true }, [FRI]: { coach: true } };
    expect(plan(week(coach)).sessions).toEqual(USUAL);
  });

  it("puts nothing on coaching days in 'none' mode", () => {
    const coach = { [MON]: { coach: true }, [WED]: { coach: true }, [FRI]: { coach: true } };
    const result = plan(week({ ...TWO_MATCHES, ...coach }), { coachDayMode: "none" });
    expect([result.sessions[MON], result.sessions[WED], result.sessions[FRI]]).toEqual(["rest", "rest", "rest"]);
    expect(result.sessions[TUE]).toBe("football");
  });

  it("allows only light work on coaching days in 'light' mode", () => {
    const coach = { [TUE]: { coach: true }, [THU]: { coach: true }, [SAT]: { coach: true } };
    const result = plan(week(coach), { coachDayMode: "light" });
    for (const day of [TUE, THU, SAT]) {
      expect(["zone2", "rest"]).toContain(result.sessions[day]);
    }
    expect(result.sessions).toContain("strength_a");
    expect(result.sessions).toContain("strength_b");
  });

  it("keeps a match on a coaching day even when coaching days are otherwise empty", () => {
    const result = plan(week({ [TUE]: { coach: true, football: true } }), { coachDayMode: "none" });
    expect(result.sessions[TUE]).toBe("football");
  });

  it("lets a busy day win over a booked match", () => {
    const result = plan(week({ [TUE]: { football: true, busy: true }, [THU]: { football: true } }));
    expect(result.sessions[TUE]).toBe("rest");
  });

  it("respects a manual pick and does not repeat it", () => {
    const result = plan(week({ ...TWO_MATCHES, [WED]: { locked: "zone2" } }));
    expect(result.sessions[WED]).toBe("zone2");
    expect(result.sessions.filter((s) => s === "zone2")).toHaveLength(1);
  });

  it("does not start the week with strength right after a strength Sunday", () => {
    const result = plan(week(TWO_MATCHES), { before: ["strength_a"] });
    expect(["strength_a", "strength_b"]).not.toContain(result.sessions[MON]);
    expect(result.sessions).toContain("strength_a");
  });

  it("rests all week and says what is missing when every day is busy", () => {
    const result = plan(week(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [i, { busy: true }]))));
    expect(result.sessions).toEqual(new Array(7).fill("rest"));
    expect(result.notes.map((n) => n.code)).toEqual([
      "missing_strength_a",
      "missing_strength_b",
      "few_high_intensity",
      "missing_zone2",
    ]);
  });

  it("flags heavy legs the day before a match", () => {
    const result = plan(week({ ...TWO_MATCHES, [MON]: { locked: "strength_a" } }));
    expect(result.notes).toContainEqual({ code: "strength_before_match", day: MON });
  });

  it("is deterministic", () => {
    const days = week({ [WED]: { busy: true }, [SAT]: { football: true }, [MON]: { coach: true } });
    expect(plan(days)).toEqual(plan(days));
  });

  it("rejects anything but whole weeks", () => {
    expect(() => plan(week().slice(0, 6))).toThrow();
    expect(() => plan([])).toThrow();
  });

  it("holds its rules for every combination of busy, match and coaching days", () => {
    // 3 flags x 7 days is too many to enumerate fully; walk a fixed pseudo-random sample.
    let seed = 20261223;
    const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const modes = ["normal", "light", "none"] as const;

    for (let run = 0; run < 400; run++) {
      const days = week(
        Object.fromEntries(
          [0, 1, 2, 3, 4, 5, 6].map((i) => [
            i,
            { busy: next() < 0.2, football: next() < 0.25, coach: next() < 0.4 },
          ]),
        ),
      );
      const mode = modes[run % modes.length];
      const { sessions } = plan(days, { coachDayMode: mode });
      const where = (target: Session) => sessions.flatMap((s, i) => (s === target ? [i] : []));

      days.forEach((day, i) => {
        if (day.busy) expect(sessions[i]).toBe("rest");
        else if (day.football) expect(sessions[i]).toBe("football");
        else if (day.coach && mode === "none") expect(sessions[i]).toBe("rest");
        else if (day.coach && mode === "light") expect(["zone2", "rest"]).toContain(sessions[i]);
        else expect(sessions[i]).not.toBe("football");
      });
      expect(where("strength_a").length).toBeLessThanOrEqual(1);
      expect(where("strength_b").length).toBeLessThanOrEqual(1);
      expect(where("zone2").length).toBeLessThanOrEqual(1);
      const [a] = where("strength_a");
      const [b] = where("strength_b");
      if (a !== undefined && b !== undefined) expect(Math.abs(a - b)).toBeGreaterThanOrEqual(2);
      if (where("football").length >= 2) expect(sessions).not.toContain("match_sim");
    }
  });
});

describe("planning across weeks", () => {
  const usualWeek = week();
  const weeks = (first: PlanDayInput[], rest: PlanDayInput[] = usualWeek) => plan([...first, ...rest, ...rest, ...rest]).sessions;

  /** Strength on Monday, the middle of the week called off, Saturday and Sunday free. */
  const interrupted = week({ [MON]: { locked: "strength_a" }, [TUE]: { locked: "rest" }, [WED]: { busy: true }, [THU]: { busy: true }, [FRI]: { busy: true } });

  it("ends an interrupted week so that the next one can be the usual one", () => {
    const sessions = weeks(interrupted);
    expect(sessions.slice(SAT, SUN + 1)).toEqual(["strength_b", "zone2"]);
    expect(sessions.slice(7, 14)).toEqual(USUAL);
  });

  it("runs on the Sunday instead when nothing hard follows at once", () => {
    const sessions = weeks(interrupted, week({ [MON]: { busy: true }, [THU]: { football: true } }));
    expect(sessions.slice(SAT, SUN + 1)).toEqual(["strength_b", "match_sim"]);
    expect(sessions[7 + TUE]).toBe("strength_a");
  });

  it("takes turns between the two strength sessions", () => {
    const sessions = plan([...usualWeek, ...usualWeek], { before: ["match_sim", "strength_b"] }).sessions;
    expect(sessions.filter((s) => s.startsWith("strength")).slice(0, 2)).toEqual(["strength_a", "strength_b"]);
  });

  it("comes back to the usual week after a holiday", () => {
    const off = week(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [i, { busy: true }])));
    expect(plan([...off, ...usualWeek, ...usualWeek], { before: USUAL }).sessions.slice(7)).toEqual([...USUAL, ...USUAL]);
  });

  it.each([2, 3, 4, 5, 6])("lifts twice again in the first week after %i weeks away", (weeksOff) => {
    const off = Array.from({ length: weeksOff }, () => week(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [i, { busy: true }])))).flat();
    const back = plan([...off, ...usualWeek, ...usualWeek], { before: USUAL }).sessions.slice(off.length);
    expect(back).toEqual([...USUAL, ...USUAL]);
  });

  it("keeps one strength session in a week full of matches", () => {
    const matches = week({ [MON]: { football: true }, [WED]: { football: true }, [FRI]: { football: true }, [SUN]: { football: true } });
    expect(plan(matches).sessions.filter((s) => s.startsWith("strength"))).toHaveLength(1);
  });

  it("never plans four hard days in a row itself", () => {
    const hard = (session: Session) => session !== "rest" && session !== "zone2";
    for (const football of [[], [TUE], [WED], [TUE, THU], [MON, WED], [WED, FRI], [TUE, SAT]]) {
      const days = week(Object.fromEntries(football.map((day) => [day, { football: true }])));
      const sessions = weeks(interrupted, days);
      for (let i = 3; i < sessions.length; i++) expect(sessions.slice(i - 3, i + 1).every(hard)).toBe(false);
    }
  });
});

describe("trainingFor", () => {
  const suggest = (days: PlanDayInput[], day: number) => trainingFor({ days, coachDayMode: "normal", before: [] }, day);
  const started = { [MON]: { locked: "strength_a" }, [TUE]: { football: true, locked: "football" }, [THU]: { football: true } } as const;

  it("keeps a day between two matches easy", () => {
    expect(suggest(week(started), WED)).toBe("zone2");
  });

  it("offers the strength session still missing", () => {
    expect(suggest(week({ ...started, [FRI]: { busy: true } }), FRI)).toBe("strength_b");
  });

  it("never answers with rest, even when the week is full", () => {
    const full = week({ [MON]: { locked: "strength_a" }, [TUE]: { locked: "football" }, [WED]: { locked: "strength_b" }, [THU]: { locked: "match_sim" }, [FRI]: { locked: "zone2" }, [SAT]: { locked: "rest" } });
    expect(suggest(full, 6)).toBe("zone2");
  });
});
