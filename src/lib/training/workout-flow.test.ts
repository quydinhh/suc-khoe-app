import { describe, expect, it } from "vitest";
import { liftAfter, liftInProgress, type LiftProgress } from "./workout-flow";

const at = (minute: number) => `2026-12-23T10:${String(minute).padStart(2, "0")}:00.000Z`;
const lift = (order: number, values: Partial<LiftProgress> = {}): LiftProgress => ({ order, name: `Bài ${order}`, done: false, asks: false, lastSetAt: null, ...values });
const finished = (order: number, minute: number, asks = false) => lift(order, { done: true, asks, lastSetAt: at(minute) });

describe("liftAfter", () => {
  it("goes on with the next lift that has sets left", () => {
    expect(liftAfter([finished(0, 5), finished(1, 10), lift(2)], 0)?.order).toBe(2);
  });

  it("does not go back to a skipped lift before the end", () => {
    expect(liftAfter([finished(0, 5), lift(1), finished(2, 15), lift(3)], 2)?.order).toBe(3);
    expect(liftAfter([finished(0, 5), lift(1), finished(2, 15), finished(3, 20)], 3)?.order).toBe(1);
  });

  it("does not depend on the order in which the lifts signed up", () => {
    expect(liftAfter([lift(3), lift(1), finished(0, 5)], 0)?.order).toBe(1);
  });

  it("ends with a question that was left open", () => {
    expect(liftAfter([finished(0, 5, true), finished(1, 10)], 1)?.order).toBe(0);
    expect(liftAfter([finished(0, 5, true), finished(1, 10), lift(2)], 1)?.order).toBe(2);
  });

  it("is null once every lift is done", () => {
    expect(liftAfter([finished(0, 5), finished(1, 10)], 1)).toBeNull();
  });
});

describe("liftInProgress", () => {
  it("is null before the first set", () => {
    expect(liftInProgress([lift(0), lift(1)])).toBeNull();
  });

  it("goes on in the lift that was left halfway", () => {
    expect(liftInProgress([finished(0, 5), lift(1, { lastSetAt: at(9) }), lift(2)])?.order).toBe(1);
  });

  it("asks an open question first", () => {
    expect(liftInProgress([finished(0, 5, true), lift(1)])?.order).toBe(0);
  });

  it("goes on after the latest lift, whatever its place", () => {
    expect(liftInProgress([finished(0, 5), lift(1), finished(2, 15), lift(3)])?.order).toBe(3);
  });

  it("stays with the last lift once all are done", () => {
    expect(liftInProgress([finished(0, 5), finished(1, 10)])?.order).toBe(1);
  });
});
