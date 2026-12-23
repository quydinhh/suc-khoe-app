import { describe, expect, it } from "vitest";
import type { PlanDay } from "@/db/schema";
import { plannedDay } from "./plan-day";

describe("plannedDay", () => {
  it("shows a busy day as rest, without the usual match", () => {
    const row = { day: "2026-01-08", session: "rest", done: false, manual: false, coach: true, busy: true, football: true } as PlanDay;
    expect(plannedDay(row)).toEqual({ day: "2026-01-08", session: "rest", done: false, manual: false, coach: true, busy: true });
  });
});
