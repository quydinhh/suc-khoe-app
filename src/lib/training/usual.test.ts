import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { isUnusual, usualBefore } from "./usual";

const TODAY = "2026-11-20";
const morning = (ago: number, hrvMs: number | null, restingHr: number | null) => ({ day: addDays(TODAY, -ago), hrvMs, restingHr });
/** Made-up ordinary mornings: HRV 54 to 66, pulse 50 to 54. */
const mornings = (count: number, from = 1) => Array.from({ length: count }, (_, i) => morning(from + i, 60 + [0, 6, -6, 3, -3][i % 5], 52 + [0, -2, 2, 1, -1][i % 5]));

describe("what is usual", () => {
  it("needs two weeks of mornings", () => {
    expect(usualBefore(TODAY, mornings(13))).toEqual({ hrvMs: null, restingHr: null });
    expect(usualBefore(TODAY, mornings(14)).hrvMs).not.toBeNull();
  });

  it("covers ordinary mornings and leaves today out of its own measure", () => {
    const usual = usualBefore(TODAY, mornings(28));
    expect(usual).toEqual({ hrvMs: { low: 54, high: 67 }, restingHr: { low: 50, high: 54 } });
    expect(usualBefore(TODAY, [...mornings(28), morning(0, 20, 90)])).toEqual(usual);
  });

  it("looks at four weeks only, each number by itself", () => {
    expect(usualBefore(TODAY, mornings(28, 29))).toEqual({ hrvMs: null, restingHr: null });
    const pulseOnly = usualBefore(TODAY, mornings(20).map((row) => ({ ...row, hrvMs: null })));
    expect(pulseOnly.hrvMs).toBeNull();
    expect(pulseOnly.restingHr).not.toBeNull();
  });

  it("is hardly moved by a number that was read wrong", () => {
    const usual = usualBefore(TODAY, [...mornings(20), morning(21, 6, 102)]);
    expect(usual.hrvMs!.low).toBeGreaterThan(48);
    expect(usual.restingHr!.high).toBeLessThan(57);
  });

  it("does not call the next beat unusual after identical mornings", () => {
    const usual = usualBefore(TODAY, Array.from({ length: 20 }, (_, i) => morning(i + 1, 60, 52)));
    expect(isUnusual(morning(0, 57, 54), usual)).toBe(false);
  });
});

describe("an unusual morning", () => {
  const usual = usualBefore(TODAY, mornings(28));

  it("takes both numbers, in the direction that means tired", () => {
    expect(isUnusual(morning(0, 40, 60), usual)).toBe(true);
    expect(isUnusual(morning(0, 40, 52), usual)).toBe(false);
    expect(isUnusual(morning(0, 60, 60), usual)).toBe(false);
    expect(isUnusual(morning(0, 90, 40), usual)).toBe(false);
  });

  it("is not claimed without the numbers", () => {
    expect(isUnusual(undefined, usual)).toBe(false);
    expect(isUnusual(morning(0, 40, null), usual)).toBe(false);
    expect(isUnusual(morning(0, 40, 60), usualBefore(TODAY, mornings(5)))).toBe(false);
  });
});
