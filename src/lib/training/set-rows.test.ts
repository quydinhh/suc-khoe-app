import { describe, expect, it } from "vitest";
import { LOADS } from "./loads";
import { brokenRow, finishedSets, firstEntry, nextRow, oddWeight, progressOf, rowName, rowProblem, type Row } from "./set-rows";

const squat = LOADS["back-squat"];
const press = LOADS["bench-press"];
const pushUp = LOADS["push-up"];

const row = (kg: string, amount: string, changes: Partial<Row> = {}): Row => ({ kg, amount, done: true, at: null, warmup: false, ...changes });
const option = { load: squat, sets: 3, kg: 60, amount: 6, warmsUp: false, saved: null };

describe("firstEntry", () => {
  it("proposes every set when nothing is saved", () => {
    const { rows, rir } = firstEntry(option);
    expect(rows.map(({ kg, amount, done }) => [kg, amount, done])).toEqual(Array(3).fill(["60", "6", false]));
    expect(rir).toBeNull();
  });

  it("continues after the saved sets with their weight", () => {
    const { rows, rir } = firstEntry({ ...option, saved: { sets: [{ kg: 62.5, amount: 5, at: null }], rir: 2 } });
    expect(rows.map(({ kg, done }) => [kg, done])).toEqual([["62,5", true], ["62,5", false], ["62,5", false]]);
    expect(rir).toBe(2);
  });

  it("proposes the warm-up again until the main sets begin", () => {
    const warmsUp = { ...option, warmsUp: true };
    expect(firstEntry(warmsUp).rows.some((set) => set.warmup)).toBe(true);
    expect(firstEntry({ ...warmsUp, saved: { sets: [{ kg: 60, amount: 6, at: null }], rir: null } }).rows.some((set) => set.warmup)).toBe(false);
  });

  it("opens an old log without a weight, but does not let it be saved over", () => {
    const { rows } = firstEntry({ ...option, saved: { sets: [{ kg: null, amount: 6, at: null }], rir: null } });
    expect(rows[0]).toMatchObject({ kg: "", done: true });
    expect(brokenRow(rows, squat)).toBe(0);
  });
});

describe("nextRow", () => {
  const warmup = (done: boolean) => row("40", "5", { warmup: true, done });
  const main = (done: boolean) => row("60", "6", { done });

  it("goes through the warm-up and then the main sets", () => {
    expect(nextRow([warmup(false), warmup(false), main(false)])).toBe(0);
    expect(nextRow([warmup(true), warmup(false), main(false)])).toBe(1);
    expect(nextRow([warmup(true), warmup(true), main(false)])).toBe(2);
  });

  it("does not ask for a warm-up set that was passed over", () => {
    expect(nextRow([warmup(true), warmup(false), main(true), main(false)])).toBe(3);
    expect(nextRow([warmup(false), main(true)])).toBeNull();
  });

  it("returns to a main set that was left out", () => {
    expect(nextRow([main(false), main(true)])).toBe(0);
  });

  it("is null after the last main set", () => {
    expect(nextRow([main(true), main(true)])).toBeNull();
  });
});

describe("rowProblem", () => {
  it("tells a missing number from one the plates cannot make", () => {
    expect(rowProblem(row("", "6"), squat)).toBe("Chưa nhập số kí.");
    expect(rowProblem(row("61,3", "6"), squat)).toBe("Số kí đi theo nấc 0,25. Gần nhất là 61,25.");
    expect(rowProblem(row("abc", "6"), squat)).toMatch(/từ 0 đến 500/);
    expect(rowProblem(row("-5", "6"), squat)).toMatch(/từ 0 đến 500/);
    expect(rowProblem(row("60", ""), squat)).toBe("Chưa nhập số lần.");
    expect(rowProblem(row("60", "6,5"), squat)).toMatch(/số nguyên/);
    expect(rowProblem(row("60", "0"), squat)).toMatch(/số nguyên/);
  });

  it("accepts what can be saved", () => {
    expect(rowProblem(row("61.25", "6"), squat)).toBeNull();
    expect(rowProblem(row("0", "12"), press)).toBeNull();
    expect(rowProblem(row("", "12"), pushUp)).toBeNull();
    expect(rowProblem(row("", "45"), LOADS.plank)).toBeNull();
  });
});

describe("finishedSets", () => {
  it("sends only finished sets and never a weight for a bodyweight exercise", () => {
    expect(finishedSets([row("20", "8", { warmup: true }), row("62,5", "6"), row("62,5", "6", { done: false })], squat)).toEqual([
      { kg: 20, amount: 8, at: null, warmup: true },
      { kg: 62.5, amount: 6, at: null },
    ]);
    expect(finishedSets([row("10", "12")], pushUp)).toEqual([{ kg: null, amount: 12, at: null }]);
  });

  it("finds the finished set that would be emptied", () => {
    expect(brokenRow([row("60", "6"), row("", "6"), row("60", "6")], squat)).toBe(1);
    expect(brokenRow([row("60", "6"), row("", "6", { done: false })], squat)).toBeNull();
  });
});

describe("oddWeight", () => {
  const usual = { lastKg: 100, kg: 102.5 };

  it("asks about a slip of the finger", () => {
    expect(oddWeight(row("10", "6"), usual, squat)).toBe("Đúng là 10 kg? Lần trước 100 kg.");
    expect(oddWeight(row("1000", "6"), usual, squat)).toMatch(/^Đúng là/);
  });

  it("stays quiet for warm-ups, usual weights, first sessions and a planned lighter start", () => {
    expect(oddWeight(row("40", "8", { warmup: true }), usual, squat)).toBeNull();
    expect(oddWeight(row("90", "6"), usual, squat)).toBeNull();
    expect(oddWeight(row("10", "6", { done: false }), usual, squat)).toBeNull();
    expect(oddWeight(row("10", "6"), { lastKg: null, kg: null }, squat)).toBeNull();
    // After a long break the proposal itself is far below the last time.
    expect(oddWeight(row("55", "6"), { lastKg: 100, kg: 60 }, squat)).toBeNull();
    // One step up from very little is a lot in percent.
    expect(oddWeight(row("5", "12"), { lastKg: 2.5, kg: 2.5 }, LOADS["triceps-pushdown"])).toBeNull();
  });
});

it("counts warm-up and main sets apart", () => {
  const rows = [row("20", "8", { warmup: true }), row("40", "5", { warmup: true }), row("60", "6")];
  expect(rows.map((_, index) => rowName(rows, index))).toEqual(["Khởi động 1", "Khởi động 2", "Hiệp 1"]);
});

describe("progressOf", () => {
  it("asks about the last set until it is answered", () => {
    const rows = [row("60", "6", { at: "2027-01-04T10:00:00Z" }), row("60", "6", { at: "2027-01-04T10:03:00Z" })];
    expect(progressOf({ rows, rir: null }, squat)).toEqual({ done: true, asks: true, lastSetAt: "2027-01-04T10:03:00Z" });
    expect(progressOf({ rows, rir: 2 }, squat).asks).toBe(false);
    expect(progressOf({ rows, rir: null }, LOADS.plank).asks).toBe(false);
  });

  it("does not wait for a warm-up set that was passed over", () => {
    const rows = [row("40", "5", { warmup: true, done: false }), row("60", "6")];
    expect(progressOf({ rows, rir: 2 }, squat)).toEqual({ done: true, asks: false, lastSetAt: null });
  });
});
