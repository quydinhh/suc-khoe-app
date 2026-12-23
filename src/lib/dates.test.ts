import { describe, expect, it } from "vitest";
import { addDays, dayInTimeZone, formatDayVi, formatDurationVi, isIsoDay } from "./dates";

describe("dayInTimeZone", () => {
  it("uses the local calendar day, not the UTC one", () => {
    // 18:30 UTC on the 22nd is already 01:30 on the 23rd in Vietnam (UTC+7).
    const instant = new Date("2026-12-22T18:30:00Z");
    expect(dayInTimeZone(instant, "Asia/Ho_Chi_Minh")).toBe("2026-12-23");
    expect(dayInTimeZone(instant, "UTC")).toBe("2026-12-22");
  });
});

describe("isIsoDay", () => {
  it("accepts real dates", () => {
    expect(isIsoDay("2026-12-23")).toBe(true);
    expect(isIsoDay("2028-02-29")).toBe(true);
  });

  it("rejects malformed or impossible dates", () => {
    expect(isIsoDay("2026-02-30")).toBe(false);
    expect(isIsoDay("2027-02-29")).toBe(false);
    expect(isIsoDay("23/12/2026")).toBe(false);
    expect(isIsoDay("2026-12-23T00:00:00Z")).toBe(false);
    expect(isIsoDay("")).toBe(false);
  });
});

describe("addDays", () => {
  it("crosses month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-12-23", -6)).toBe("2026-12-17");
  });
});

describe("formatting", () => {
  it("formats a day in Vietnamese", () => {
    expect(formatDayVi("2026-12-23")).toBe("Thứ Tư, 23/12");
  });

  it("formats durations", () => {
    expect(formatDurationVi(450)).toBe("7 giờ 30 phút");
    expect(formatDurationVi(480)).toBe("8 giờ");
    expect(formatDurationVi(45)).toBe("45 phút");
    expect(formatDurationVi(0)).toBe("0 phút");
  });
});
