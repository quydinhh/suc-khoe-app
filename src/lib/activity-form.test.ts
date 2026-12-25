import { describe, expect, it } from "vitest";
import { activityDoubts, activityFormValues, activityId, fillGaps, isSameActivity, isUnchanged, namedZones, parseActivityForm, parseActivityId, replacementDoubt, type ActivityInput } from "./activity-form";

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

  it("knows a form that was sent again from one with a corrected number", () => {
    const parsed = parseActivityForm(form({ durationMinutes: "40", effort: "6" }));
    if (!parsed.ok) throw new Error("not parsed");
    expect(isUnchanged(parsed.value, { ...parsed.value })).toBe(true);
    expect(isUnchanged(parsed.value, { ...parsed.value, durationMinutes: 45 })).toBe(false);
    expect(isUnchanged(parsed.value, { ...parsed.value, effort: 7 })).toBe(false);
    expect(isUnchanged(parsed.value, { ...parsed.value, startTime: "18:00:00" })).toBe(false);
    expect(isUnchanged({ ...parsed.value, startTime: "18:00" }, { ...parsed.value, startTime: "18:00:00" })).toBe(true);
  });

  it("names heart rate zones as the watch does and leaves out the unknown ones", () => {
    const zones = { zone1Minutes: 47, zone2Minutes: 9, zone3Minutes: 0, zone4Minutes: null, zone5Minutes: null };
    expect(namedZones(zones)).toEqual({ "Ưa khí cơ bản": 47, "Ưa khí nâng cao": 9, "Ngưỡng lactate": 0 });
  });

  it("refuses a day with a slip in the year", () => {
    expect(parseActivityForm(form({ day: "0026-11-14", durationMinutes: "60" }))).toEqual({ ok: false, errors: ["Ngày không hợp lệ."] });
  });

  it("reads thousands in whole numbers and nowhere else", () => {
    const parse = (values: Record<string, string>) => {
      const parsed = parseActivityForm(form(values));
      return parsed.ok ? parsed.value : parsed.errors;
    };
    expect(parse({ calories: "1.240", activeCalories: "1,105" })).toMatchObject({ calories: 1240, activeCalories: 1105 });
    expect(parse({ calories: "980", distanceKm: "6.450", topSpeed: "12.5" })).toMatchObject({ calories: 980, distanceKm: 6.45, topSpeed: 12.5 });
    expect(parse({ calories: "12,5" })).toEqual(["Tổng calo phải là số nguyên từ 0 đến 5000."]);
    expect(parse({ calories: "1.24" })).toEqual(["Tổng calo phải là số nguyên từ 0 đến 5000."]);
  });

  it("doubts numbers that do not fit together", () => {
    const doubts = (values: Record<string, string>) => {
      const parsed = parseActivityForm(form(values));
      return parsed.ok ? activityDoubts(parsed.value) : null;
    };
    expect(doubts({ durationMinutes: "60", zone1Minutes: "13", zone3Minutes: "50" })).toEqual([]);
    expect(doubts({ durationMinutes: "60", zone1Minutes: "25", zone3Minutes: "50" })).toEqual([expect.stringContaining("75 phút")]);
    expect(doubts({ calories: "600", activeCalories: "700" })).toEqual(["Calo hoạt động 700 lớn hơn tổng calo 600."]);
    expect(doubts({ activeCalories: "700", zone1Minutes: "90" })).toEqual([]);
  });

  it("asks about numbers that no body can reach", () => {
    const doubts = (values: Record<string, string>) => {
      const parsed = parseActivityForm(form(values));
      return parsed.ok ? activityDoubts(parsed.value) : null;
    };
    // A real match and a real run.
    expect(doubts({ durationMinutes: "70", distanceKm: "6,45", calories: "1240", maxHr: "190", topSpeed: "24", hrEnd: "170", hrAfter: "120" })).toEqual([]);
    expect(doubts({ session: "match_sim", durationMinutes: "40", distanceKm: "6,5", topSpeed: "9" })).toEqual([]);
    // 6,45 read as 64,5.
    expect(doubts({ durationMinutes: "70", distanceKm: "64,5" })).toEqual(["64,5 km trong 70 phút là trung bình 55,3 km/h, nhanh bất thường."]);
    expect(doubts({ session: "zone2", durationMinutes: "60", distanceKm: "28" })).toEqual([]);
    expect(doubts({ session: "match_sim", durationMinutes: "30", distanceKm: "8", topSpeed: "12" })).toEqual(["8 km trong 30 phút là trung bình 16 km/h, cao hơn tốc độ nhanh nhất 12 km/h."]);
    expect(doubts({ durationMinutes: "20", calories: "3000" })).toEqual(["3.000 kcal trong 20 phút là nhiều bất thường."]);
    expect(doubts({ maxHr: "180", hrEnd: "185" })).toEqual(["Nhịp tim lúc dừng 185 cao hơn nhịp tim cao nhất 180."]);
    expect(doubts({ hrEnd: "150", hrAfter: "160" })).toEqual(["Nhịp tim sau 2 phút nghỉ 160 cao hơn lúc dừng 150."]);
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

describe("a second activity on one day", () => {
  const input = (values: Record<string, string>): ActivityInput => {
    const parsed = parseActivityForm(form(values));
    if (!parsed.ok) throw new Error(parsed.errors.join());
    return parsed.value;
  };
  const saved = input({ startTime: "18:00", durationMinutes: "70", avgHr: "150", effort: "7" });

  it("is the same one only when it started at the same time", () => {
    expect(isSameActivity(input({ startTime: "18:00", durationMinutes: "70" }), saved)).toBe(true);
    // The database hands times back with seconds.
    expect(isSameActivity(input({ startTime: "18:00", durationMinutes: "70" }), { ...saved, startTime: "18:00:00" })).toBe(true);
    expect(isSameActivity(input({ startTime: "20:30", durationMinutes: "70" }), saved)).toBe(false);
    expect(isSameActivity(input({ durationMinutes: "70" }), { ...saved, startTime: null })).toBe(false);
  });

  it("names what would be lost", () => {
    expect(replacementDoubt("football", saved)).toMatch(/ 70 phút lúc 18:00\. Lưu là thay buổi đó\.$/);
    expect(replacementDoubt("football", { startTime: null, durationMinutes: null })).not.toMatch(/null|undefined/);
  });

  it("keeps what an earlier picture showed", () => {
    const again = input({ startTime: "18:00", durationMinutes: "71", source: "screenshot" });
    expect(fillGaps(again, saved)).toMatchObject({ durationMinutes: 71, avgHr: 150, effort: 7, source: "screenshot" });
  });

  it("is found again by its day and kind", () => {
    expect(parseActivityId(activityId(saved))).toEqual({ day: saved.day, session: "football" });
    for (const value of [null, "", "2026-11-14", "2026-13-40 football", "2026-11-14 strength_a", "2026-11-14 football x"]) expect(parseActivityId(value)).toBeNull();
  });
});
