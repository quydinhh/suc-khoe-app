import { describe, expect, it } from "vitest";
import { daysOffFrom, isLongBreak } from "./days-off";

const january = (day: number) => `2026-01-${String(day).padStart(2, "0")}`;
const week = (...off: number[]) => Array.from({ length: 20 }, (_, index) => ({ day: january(index + 1), busy: off.includes(index + 1) }));

describe("daysOffFrom", () => {
  it("finds the end of the days off in a row and the week after it", () => {
    expect(daysOffFrom(january(5), week(3, 5, 6, 7, 9), january(18))).toEqual({
      until: january(7),
      more: [8, 9, 10, 11, 12, 13, 14].map(january),
    });
  });

  it("offers no day that cannot be changed", () => {
    expect(daysOffFrom(january(16), week(16), january(18))?.more).toEqual([january(17), january(18)]);
    expect(daysOffFrom(january(18), week(18), january(18))?.more).toEqual([]);
  });

  it("knows nothing of a day that is not off", () => {
    expect(daysOffFrom(january(5), week(4, 6), january(18))).toBeNull();
  });
});

describe("isLongBreak", () => {
  it("starts at three days in a row, seen from any of them", () => {
    expect([5, 6, 7].map((day) => isLongBreak(january(day), week(5, 6, 7)))).toEqual([true, true, true]);
    expect([5, 6].map((day) => isLongBreak(january(day), week(5, 6, 8)))).toEqual([false, false]);
    expect(isLongBreak(january(8), week(5, 6, 7))).toBe(false);
  });
});
