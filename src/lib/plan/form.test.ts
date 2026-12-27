import { describe, expect, it } from "vitest";
import { parsePlanDefaults, parsePlanOp, planOp } from "./form";

function form(fields: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const item of Array.isArray(value) ? value : [value]) data.append(name, item);
  }
  return data;
}

describe("parsePlanOp", () => {
  it("round-trips every button value that planOp builds", () => {
    const day = "2026-12-23";
    expect(parsePlanOp(form({ day, op: planOp.flag("busy", true) }))).toEqual({
      ok: true,
      value: { kind: "flag", day, flag: "busy", value: true },
    });
    expect(parsePlanOp(form({ day, op: planOp.flag("football", false) }))).toEqual({
      ok: true,
      value: { kind: "flag", day, flag: "football", value: false },
    });
    expect(parsePlanOp(form({ day, op: planOp.session("zone2") }))).toEqual({
      ok: true,
      value: { kind: "session", day, session: "zone2" },
    });
    expect(parsePlanOp(form({ day, op: planOp.session(null) }))).toEqual({
      ok: true,
      value: { kind: "session", day, session: null },
    });
    expect(parsePlanOp(form({ day, op: planOp.done(true) }))).toEqual({
      ok: true,
      value: { kind: "done", day, value: true },
    });
    expect(parsePlanOp(form({ day, op: planOp.train() }))).toEqual({ ok: true, value: { kind: "train", day } });
    expect(parsePlanOp(form({ day, op: planOp.daysOff("2026-12-27") }))).toEqual({ ok: true, value: { kind: "days_off", day, to: "2026-12-27" } });
    expect(parsePlanOp(form({ day, op: planOp.daysOn() }))).toEqual({ ok: true, value: { kind: "days_on", day } });
    expect(parsePlanOp(form({ day, op: planOp.ill(true) }))).toEqual({ ok: true, value: { kind: "ill", day, value: true } });
    const id = "0b6f7f0e-54a4-4a0c-9a55-0f7a3d1c2b11";
    expect(parsePlanOp(form({ op: planOp.undo(id) }))).toEqual({ ok: true, value: { kind: "undo", id } });
  });

  it("reads a week's coaching days, sorted and without repeats", () => {
    expect(parsePlanOp(form({ monday: "2026-12-21", op: "coach_week:4,0,2,0" }))).toEqual({
      ok: true,
      value: { kind: "coach_week", monday: "2026-12-21", weekdays: [0, 2, 4] },
    });
    expect(parsePlanOp(form({ monday: "2026-12-21", op: planOp.coachWeek([]) }))).toEqual({
      ok: true,
      value: { kind: "coach_week", monday: "2026-12-21", weekdays: [] },
    });
  });

  it("rejects a coaching week that does not start on a Monday", () => {
    expect(parsePlanOp(form({ monday: "2026-12-23", op: "coach_week:0" })).ok).toBe(false);
  });

  it("rejects a match as a hand-picked session: matches are booked with the flag", () => {
    expect(parsePlanOp(form({ day: "2026-12-23", op: "session:football" })).ok).toBe(false);
  });

  it.each([
    ["no op", { day: "2026-12-23" }],
    ["unknown op", { day: "2026-12-23", op: "delete:1" }],
    ["unknown flag", { day: "2026-12-23", op: "flag:admin:1" }],
    ["flag without a value", { day: "2026-12-23", op: "flag:busy" }],
    ["value that is not 0 or 1", { day: "2026-12-23", op: "done:yes" }],
    ["trailing parts", { day: "2026-12-23", op: "flag:busy:1:1" }],
    ["training with a session attached", { day: "2026-12-23", op: "train:zone2" }],
    ["impossible date", { day: "2026-02-30", op: "done:1" }],
    ["missing day", { op: "done:1" }],
    ["undo without an id", { op: "undo" }],
    ["undo with something else than an id", { op: "undo:1" }],
    ["days off that end before they start", { day: "2026-12-23", op: "days_off:2026-12-22" }],
    ["days off without an end", { day: "2026-12-23", op: "days_off" }],
    ["days off until an impossible date", { day: "2026-12-23", op: "days_off:2026-12-32" }],
    ["an illness without a value", { day: "2026-12-23", op: "ill" }],
    ["weekday out of range", { monday: "2026-12-21", op: "coach_week:7" }],
  ])("rejects %s", (_name, fields) => {
    expect(parsePlanOp(form(fields)).ok).toBe(false);
  });
});

describe("parsePlanDefaults", () => {
  it("reads checked weekdays and the coaching rule", () => {
    expect(parsePlanDefaults(form({ football: ["3", "1"], coach: ["0", "2", "4"], coachDayMode: "light" }))).toEqual({
      ok: true,
      value: { defaultFootballDays: [1, 3], defaultCoachDays: [0, 2, 4], coachDayMode: "light" },
    });
  });

  it("accepts a week with no usual match or coaching day", () => {
    expect(parsePlanDefaults(form({ coachDayMode: "normal" }))).toEqual({
      ok: true,
      value: { defaultFootballDays: [], defaultCoachDays: [], coachDayMode: "normal" },
    });
  });

  it("rejects an unknown coaching rule or weekday", () => {
    expect(parsePlanDefaults(form({ coachDayMode: "heavy" })).ok).toBe(false);
    expect(parsePlanDefaults(form({ football: ["9"], coachDayMode: "normal" })).ok).toBe(false);
  });
});
