import { describe, expect, it } from "vitest";
import { chartsOf, ENOUGH_SLEEP, MEASURES } from "./charts";
import { addDays } from "./dates";

const TODAY = "2026-11-20";
const mornings = (days: number, value: (ago: number) => number) => Array.from({ length: days }, (_, i) => ({ day: addDays(TODAY, i - days + 1), value: value(days - 1 - i) }));

describe("chartsOf", () => {
  it("gives every morning its own place in four weeks and every week in three months", () => {
    const [month, quarter] = chartsOf(MEASURES.hrv, mornings(91, () => 60), TODAY, { low: 50, high: 70 });
    expect([month.slots, month.points.length, month.points[0].slot, month.points.at(-1)!.slot]).toEqual([28, 28, 0, 27]);
    expect(month.points.at(-1)).toMatchObject({ when: "Hôm nay", text: "60 ms" });
    expect([quarter.slots, quarter.points.length, quarter.points[0].slot, quarter.points.at(-1)!.slot]).toEqual([13, 13, 0, 12]);
    expect(quarter.points.at(-1)!.when).toBe("14/11 – 20/11");
  });

  it("leaves a gap for a morning without a number", () => {
    const known = mornings(28, () => 60).filter(({ day }) => day !== addDays(TODAY, -3));
    expect(chartsOf(MEASURES.hrv, known, TODAY, null)[0].points.map(({ slot }) => slot)).not.toContain(24);
  });

  it("starts bars at zero and keeps a small change of a line small", () => {
    const [sleep] = chartsOf(MEASURES.sleep, mornings(28, () => 400), TODAY, ENOUGH_SLEEP, true);
    expect(sleep.scale).toEqual({ low: 0, high: 540 });
    const [pulse] = chartsOf(MEASURES.heart, mornings(28, (ago) => 60 + (ago % 2)), TODAY, null);
    expect(pulse.scale.high - pulse.scale.low).toBeGreaterThan(12);
    expect(pulse.scale.low).toBeLessThan(60);
  });

  it("shows what single mornings usually are only next to single mornings", () => {
    const [month, quarter] = chartsOf(MEASURES.hrv, mornings(91, (ago) => 60 + (ago % 5)), TODAY, { low: 50, high: 70 });
    expect(month.marks.map(({ text }) => text)).toEqual(["70", "50"]);
    expect(quarter.band).toBeNull();
  });

  it("says how many mornings are missing instead of drawing two or three", () => {
    const [month] = chartsOf(MEASURES.hrv, mornings(3, () => 60), TODAY, null);
    expect(month.points).toEqual([]);
    expect(month.stats).toEqual([]);
    expect(month.note).toBe("Cần thêm 4 sáng có số. Số liệu có từ 18/11.");
  });

  it("says since when there are numbers when a range is longer than that", () => {
    const [month, quarter] = chartsOf(MEASURES.heart, mornings(40, () => 60), TODAY, null);
    expect(month.note).toBe("Chưa thay đổi rõ.");
    expect(quarter.note).toBe("Chưa thay đổi rõ. Số liệu có từ 12/10.");
  });
});
