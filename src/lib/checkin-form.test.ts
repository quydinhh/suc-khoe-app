import { describe, expect, it } from "vitest";
import { parseCheckinForm } from "./checkin-form";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const complete = {
  day: "2026-12-23",
  sleepHours: "7",
  sleepMins: "30",
  sleepScore: "82",
  restingHr: "54",
  hrvMs: "61",
  energy: "4",
  soreness: "2",
  note: "  Đá banh tối qua  ",
};

describe("parseCheckinForm", () => {
  it("converts a complete form into typed values", () => {
    expect(parseCheckinForm(form(complete))).toEqual({
      ok: true,
      value: {
        day: "2026-12-23",
        sleepMinutes: 450,
        sleepScore: 82,
        restingHr: 54,
        hrvMs: 61,
        energy: 4,
        soreness: 2,
        note: "Đá banh tối qua",
      },
    });
  });

  it("treats blank and missing fields as not measured", () => {
    const result = parseCheckinForm(form({ day: "2026-12-23", sleepHours: "8", restingHr: "" }));
    expect(result).toEqual({
      ok: true,
      value: {
        day: "2026-12-23",
        sleepMinutes: 480,
        sleepScore: null,
        restingHr: null,
        hrvMs: null,
        energy: null,
        soreness: null,
        note: null,
      },
    });
  });

  it("keeps sleep empty when neither hours nor minutes are given", () => {
    const result = parseCheckinForm(form({ day: "2026-12-23", energy: "3" }));
    expect(result.ok && result.value.sleepMinutes).toBe(null);
  });

  it("requires at least one metric", () => {
    const result = parseCheckinForm(form({ day: "2026-12-23", note: "chỉ có ghi chú" }));
    expect(result).toEqual({ ok: false, errors: ["Hãy nhập ít nhất một chỉ số."] });
  });

  it("rejects out-of-range and non-integer numbers with a message per field", () => {
    const result = parseCheckinForm(form({ ...complete, restingHr: "300", sleepScore: "8.5", energy: "6" }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual([
        "Điểm giấc ngủ phải là số nguyên từ 0 đến 100.",
        "Nhịp tim nghỉ phải là số nguyên từ 25 đến 150.",
        "Năng lượng phải là số nguyên từ 1 đến 5.",
      ]);
    }
  });

  it("rejects an invalid day and more than 24 hours of sleep", () => {
    expect(parseCheckinForm(form({ ...complete, day: "2026-02-30" }))).toEqual({
      ok: false,
      errors: ["Ngày không hợp lệ."],
    });
    expect(parseCheckinForm(form({ ...complete, sleepHours: "24", sleepMins: "1" }))).toEqual({
      ok: false,
      errors: ["Thời gian ngủ không thể quá 24 giờ."],
    });
  });
});
