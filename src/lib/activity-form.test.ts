import { describe, expect, it } from "vitest";
import { activityFormValues, parseActivityForm } from "./activity-form";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({ day: "2026-11-14", session: "football", ...values })) data.set(name, value);
  return data;
}

describe("parseActivityForm", () => {
  it("accepts a decimal comma and leaves empty numbers out", () => {
    const parsed = parseActivityForm(form({ distanceKm: "6,45", avgHr: "161", startTime: "20:05", effort: "9", source: "screenshot" }));
    expect(parsed.ok && parsed.value).toMatchObject({
      day: "2026-11-14",
      session: "football",
      distanceKm: 6.45,
      avgHr: 161,
      maxHr: null,
      startTime: "20:05",
      effort: 9,
      source: "screenshot",
    });
  });

  it("rejects a workout without numbers, impossible numbers and other sessions", () => {
    expect(parseActivityForm(form({})).ok).toBe(false);
    expect(parseActivityForm(form({ avgHr: "400" })).ok).toBe(false);
    expect(parseActivityForm(form({ avgHr: "170", maxHr: "150" })).ok).toBe(false);
    expect(parseActivityForm(form({ avgHr: "150", session: "strength_a" })).ok).toBe(false);
    expect(parseActivityForm(form({ avgHr: "150", day: "2026-02-30" })).ok).toBe(false);
  });

  it("fills a form that parses back to the same numbers", () => {
    const values = activityFormValues({ day: "2026-11-14", session: "match_sim", startTime: "18:30:00", effort: 7 }, { distanceKm: 5.2, topSpeed: 8 });
    expect(values).toMatchObject({ distanceKm: "5,2", topSpeed: "8", startTime: "18:30", effort: "7", avgHr: "" });
    const parsed = parseActivityForm(form(values));
    expect(parsed.ok && parsed.value).toMatchObject({ session: "match_sim", distanceKm: 5.2, topSpeed: 8, effort: 7 });
  });
});
