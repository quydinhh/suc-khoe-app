import { describe, expect, it } from "vitest";
import { checkinDoubts, checkinFormValues, filledMetrics, metricInputs, metricsToForm, parseCheckinForm } from "./checkin-form";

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
  note: "  Đá banh tối qua  ",
};

/** Everything the form leaves empty, as stored. */
const blank = {
  readiness: null,
  sleepMinutes: null,
  sleepScore: null,
  restingHr: null,
  hrvMs: null,
  deepMinutes: null,
  lightMinutes: null,
  remMinutes: null,
  napMinutes: null,
  bedTime: null,
  wakeTime: null,
  awakenings: null,
  sleepHr: null,
  spo2: null,
  respRate: null,
  note: null,
  source: "manual",
};

describe("parseCheckinForm", () => {
  it("converts a complete form into typed values", () => {
    expect(parseCheckinForm(form(complete))).toEqual({
      ok: true,
      value: {
        ...blank,
        day: "2026-12-23",
        sleepMinutes: 450,
        sleepScore: 82,
        restingHr: 54,
        hrvMs: 61,
        note: "Đá banh tối qua",
      },
    });
  });

  it("refuses a day with a slip in the year", () => {
    expect(parseCheckinForm(form({ ...complete, day: "1026-12-23" }))).toEqual({ ok: false, errors: ["Ngày không hợp lệ."] });
  });

  it("treats blank and missing fields as not measured", () => {
    const result = parseCheckinForm(form({ day: "2026-12-23", sleepHours: "8", restingHr: "" }));
    expect(result).toEqual({
      ok: true,
      value: {
        ...blank,
        day: "2026-12-23",
        sleepMinutes: 480,
      },
    });
  });

  it("reads the details a screenshot fills in", () => {
    const result = parseCheckinForm(
      form({
        day: "2026-12-23",
        readiness: "77",
        deepHours: "1",
        deepMins: "35",
        napMins: "20",
        bedTime: "23:41",
        wakeTime: "06:30",
        awakenings: "0",
        spo2: "97",
        respRate: "14",
        source: "screenshot",
      }),
    );
    expect(result).toEqual({
      ok: true,
      value: {
        ...blank,
        day: "2026-12-23",
        readiness: 77,
        deepMinutes: 95,
        napMinutes: 20,
        bedTime: "23:41",
        wakeTime: "06:30",
        awakenings: 0,
        spo2: 97,
        respRate: 14,
        source: "screenshot",
      },
    });
  });

  it("rejects an impossible clock time and an unknown source falls back to manual", () => {
    expect(parseCheckinForm(form({ ...complete, bedTime: "25:10" }))).toEqual({
      ok: false,
      errors: ["Giờ đi ngủ phải là giờ hợp lệ."],
    });
    const result = parseCheckinForm(form({ ...complete, source: "elsewhere" }));
    expect(result.ok && result.value.source).toBe("manual");
  });

  it("keeps sleep empty when neither hours nor minutes are given", () => {
    const result = parseCheckinForm(form({ day: "2026-12-23", restingHr: "60" }));
    expect(result.ok && result.value.sleepMinutes).toBe(null);
  });

  it("requires at least one metric", () => {
    const result = parseCheckinForm(form({ day: "2026-12-23", note: "chỉ có ghi chú" }));
    expect(result).toEqual({ ok: false, errors: ["Hãy nhập ít nhất một chỉ số."] });
  });

  it("rejects out-of-range and non-integer numbers with a message per field", () => {
    const result = parseCheckinForm(form({ ...complete, restingHr: "300", sleepScore: "8.5" }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toEqual([
        "Điểm giấc ngủ phải là số nguyên từ 0 đến 100.",
        "Nhịp tim nghỉ phải là số nguyên từ 25 đến 150.",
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

describe("checkinDoubts", () => {
  const doubts = (fields: Record<string, string>) => {
    const parsed = parseCheckinForm(form({ day: "2026-12-23", ...fields }));
    return parsed.ok ? checkinDoubts(parsed.value) : null;
  };
  const stages = { deepHours: "1", deepMins: "30", lightHours: "4", lightMins: "0", remHours: "1", remMins: "20" };

  it("compares the stages with the whole night, with or without the nap", () => {
    expect(doubts({ sleepHours: "6", sleepMins: "50", ...stages })).toEqual([]);
    expect(doubts({ sleepHours: "7", sleepMins: "20", napMins: "30", ...stages })).toEqual([]);
    expect(doubts({ sleepHours: "8", sleepMins: "50", ...stages })).toEqual([
      "Ngủ sâu, nhẹ và REM cộng lại là 6 giờ 50 phút, còn thời gian ngủ là 8 giờ 50 phút.",
    ]);
    expect(doubts({ sleepHours: "8", deepHours: "1" })).toEqual([]);
  });

  it("compares the night with the time in bed, also past midnight", () => {
    expect(doubts({ sleepHours: "6", sleepMins: "30", bedTime: "23:41", wakeTime: "06:30" })).toEqual([]);
    expect(doubts({ sleepHours: "8", bedTime: "23:41", wakeTime: "05:30" })).toEqual(["Từ 23:41 đến 05:30 chỉ có 5 giờ 49 phút, còn thời gian ngủ là 8 giờ."]);
    expect(doubts({ sleepHours: "5", bedTime: "00:30", wakeTime: "06:00" })).toEqual([]);
  });
});

describe("metricsToForm", () => {
  it("splits durations and trims seconds, leaving missing metrics out", () => {
    expect(metricsToForm({ sleepMinutes: 425, wakeTime: "06:30:00", hrvMs: 61, spo2: null })).toEqual({
      sleepHours: "7",
      sleepMins: "5",
      wakeTime: "06:30",
      hrvMs: "61",
    });
  });

  it("starts a day without data from blanks", () => {
    const values = checkinFormValues("2026-12-23", undefined);
    expect(values.day).toBe("2026-12-23");
    expect(Object.entries(values).filter(([name, value]) => name !== "day" && value !== "")).toEqual([]);
  });
});

describe("filledMetrics", () => {
  const filled = (metrics: Parameters<typeof metricsToForm>[0]) => filledMetrics({ ...checkinFormValues("2026-12-23", undefined), ...metricsToForm(metrics) });

  it("lists every number there is, each with inputs of its own to correct it in", () => {
    const all = {
      readiness: 86, sleepMinutes: 425, sleepScore: 81, restingHr: 52, hrvMs: 61, deepMinutes: 90, lightMinutes: 240, remMinutes: 95, napMinutes: 45,
      bedTime: "23:10", wakeTime: "06:30", awakenings: 1, sleepHr: 55, spo2: 97, respRate: 14.5,
    };
    const metrics = filled(all);
    expect(metrics.map(({ key }) => key).sort()).toEqual(Object.keys(all).sort());
    const inputs = metrics.flatMap(({ key }) => metricInputs(key).map(({ name }) => name));
    expect(new Set(inputs).size).toBe(inputs.length);
    expect([...inputs, "day", "note"].sort()).toEqual(Object.keys(checkinFormValues("2026-12-23", undefined)).sort());
    expect(metrics.slice(0, 2)).toEqual([
      { key: "sleepMinutes", label: "Thời gian ngủ", value: "7:05", unit: null },
      { key: "readiness", label: "Điểm sẵn sàng", value: "86", unit: null },
    ]);
  });

  it("leaves out what is missing, but not a zero", () => {
    expect(filled({ hrvMs: 61, awakenings: 0 }).map(({ key, value }) => [key, value])).toEqual([["hrvMs", "61"], ["awakenings", "0"]]);
    expect(filled({})).toEqual([]);
  });
});
