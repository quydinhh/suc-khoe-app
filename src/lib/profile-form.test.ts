import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { maxHrByAge, median, restingEnergy, weightNear, weightTrend } from "./body";
import { parseProfileForm, parseWeight, profileDoubts, weightDoubts } from "./profile-form";

const TODAY = "2026-11-18";
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};
const EMPTY = { name: null, birthYear: null, sex: null, heightCm: null, maxHr: null };

describe("the profile form", () => {
  it("reads what is filled in and leaves the rest open", () => {
    expect(parseProfileForm(form({}), TODAY)).toEqual({ ok: true, value: EMPTY });
    expect(parseProfileForm(form({ name: "  Minh ", birthYear: "1990", sex: "male", heightCm: "180", maxHr: "" }), TODAY)).toEqual({
      ok: true,
      value: { name: "Minh", birthYear: 1990, sex: "male", heightCm: 180, maxHr: null },
    });
    expect(parseProfileForm(form({ sex: "other" }), TODAY)).toEqual({ ok: true, value: EMPTY });
  });

  it("refuses numbers that cannot be", () => {
    const errors = (values: Record<string, string>) => {
      const parsed = parseProfileForm(form(values), TODAY);
      return parsed.ok ? [] : parsed.errors;
    };
    expect(errors({ birthYear: "90" })).toEqual(["Năm sinh phải là số từ 1926 đến 2011."]);
    expect(errors({ heightCm: "1,8", maxHr: "300" })).toHaveLength(2);
    expect(errors({ heightCm: "abc" })).toHaveLength(1);
    expect(errors({ name: "x".repeat(41) })).toHaveLength(1);
  });

  it("asks about a limit far from what is usual at that age", () => {
    expect(profileDoubts({ ...EMPTY, birthYear: 1990, maxHr: 195 }, TODAY)).toEqual([]);
    expect(profileDoubts({ ...EMPTY, birthYear: 1990, maxHr: 139 }, TODAY)[0]).toContain("khoảng 183");
    expect(profileDoubts({ ...EMPTY, maxHr: 139 }, TODAY)).toEqual([]);
  });
});

describe("a weigh-in", () => {
  it("takes a decimal comma or point", () => {
    expect(parseWeight(form({ kg: "80,4" }))).toEqual({ ok: true, value: 80.4 });
    expect(parseWeight(form({ kg: "80.45" }))).toMatchObject({ ok: true });
    for (const kg of ["", "-80", "0", "804", "tám mươi"]) expect(parseWeight(form({ kg })).ok).toBe(false);
  });

  it("is asked about when it is far from the last one", () => {
    const last = { day: "2026-11-11", kg: 80 };
    expect(weightDoubts(81.5, TODAY, last)).toEqual([]);
    expect(weightDoubts(76, TODAY, last)).toEqual([]);
    expect(weightDoubts(90, TODAY, last)).toEqual(["Lần cân 11/11 là 80 kg, lệch 10 kg."]);
    expect(weightDoubts(90, TODAY, undefined)).toEqual([]);
    expect(weightDoubts(90, TODAY, { day: "2026-08-01", kg: 80 })).toEqual([]);
  });
});

describe("body calculations", () => {
  it("follow the published formulas", () => {
    expect(maxHrByAge(1986, TODAY)).toBe(180);
    // 800 + 1125 − 200 + 5 = 1730 and 600 + 1000 − 150 − 161 = 1289.
    expect(restingEnergy({ kg: 80, heightCm: 180, birthYear: 1986, sex: "male" }, TODAY)).toBe(1750);
    expect(restingEnergy({ kg: 60, heightCm: 160, birthYear: 1996, sex: "female" }, TODAY)).toBe(1300);
    expect([median([]), median([52]), median([60, 50, 52]), median([50, 53])]).toEqual([null, 52, 52, 52]);
  });
});

describe("the weight trend", () => {
  const weights = (...entries: [ago: number, kg: number][]) => entries.map(([ago, kg]) => ({ day: addDays(TODAY, -ago), kg }));

  it("needs three weigh-ins over ten days", () => {
    expect(weightTrend([])).toBeNull();
    expect(weightTrend(weights([20, 81], [0, 80]))).toBeNull();
    expect(weightTrend(weights([9, 81], [5, 80.5], [0, 80]))).toBeNull();
    // Old ones do not count.
    expect(weightTrend(weights([60, 85], [40, 84], [0, 80]))).toBeNull();
  });

  it("follows all weigh-ins, not only the first and the last", () => {
    expect(weightTrend(weights([28, 80], [21, 80.3], [14, 80.6], [7, 80.9], [0, 81.2]))).toEqual({ change: 1.2, days: 28, tooFast: false });
    expect(weightTrend(weights([14, 80], [7, 80.4], [0, 80.1]))).toEqual({ change: 0, days: 14, tooFast: false });
    // One heavy evening at the end is not a gain of two kilograms.
    expect(weightTrend(weights([28, 80], [21, 80], [14, 80], [7, 80], [0, 82]))?.change).toBeLessThan(2);
  });

  it("warns about losing more than 0.7% a week", () => {
    expect(weightTrend(weights([28, 81.6], [14, 80.8], [0, 80]))).toEqual({ change: -1.6, days: 28, tooFast: false });
    expect(weightTrend(weights([28, 83], [14, 81.5], [0, 80]))).toEqual({ change: -3, days: 28, tooFast: true });
  });

  it("finds the weight that belongs to a day", () => {
    const own = weights([40, 84], [10, 81], [0, 80]);
    expect(weightNear(own, TODAY)).toBe(80);
    expect(weightNear(own, addDays(TODAY, -8))).toBe(81);
    expect(weightNear(own, addDays(TODAY, -90))).toBeNull();
    expect(weightNear([], TODAY)).toBeNull();
  });
});
