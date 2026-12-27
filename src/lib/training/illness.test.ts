import { describe, expect, it } from "vitest";
import { easyDays, easyDaysAfter, illnessOn } from "./illness";
import type { Feeling } from "./readiness";

const january = (day: number) => `2026-01-${String(day).padStart(2, "0")}`;
const said = (feelings: Record<number, Feeling | null>) => Object.entries(feelings).map(([day, feeling]) => ({ day: january(Number(day)), feeling }));

describe("illnessOn", () => {
  it("goes on in silence until the owner says something else", () => {
    const rows = said({ 5: "sick", 6: null, 9: "well" });
    expect(illnessOn(january(4), rows)).toBeNull();
    expect(illnessOn(january(5), rows)).toEqual({ days: 1, back: null });
    expect(illnessOn(january(8), rows)).toEqual({ days: 4, back: null });
    expect(illnessOn(january(9), rows)).toEqual({ days: 4, back: 1 });
    expect(illnessOn(january(12), rows)).toEqual({ days: 4, back: 4 });
    expect(illnessOn(january(13), rows)).toBeNull();
  });

  it("counts being tired or in pain as no longer ill", () => {
    expect(illnessOn(january(7), said({ 5: "sick", 7: "tired" }))).toEqual({ days: 2, back: 1 });
    expect(illnessOn(january(7), said({ 5: "sick", 7: "pain" }))).toEqual({ days: 2, back: 1 });
  });

  it("goes on counting when it comes back within the easy days", () => {
    expect(illnessOn(january(11), said({ 5: "sick", 9: "well", 11: "sick" }))).toEqual({ days: 7, back: null });
    expect(illnessOn(january(13), said({ 5: "sick", 9: "well", 13: "sick" }))).toEqual({ days: 1, back: null });
  });

  it("does not depend on the order of the rows", () => {
    expect(illnessOn(january(9), said({ 5: "sick", 9: "well" }).reverse())).toEqual({ days: 4, back: 1 });
  });
});

describe("easy days", () => {
  it("are as many as the days of illness, between two and fourteen", () => {
    expect([1, 2, 5, 14, 30].map((days) => easyDaysAfter({ days }))).toEqual([2, 2, 5, 14, 14]);
  });

  it("start on the day the owner is well again", () => {
    expect(easyDays(said({ 5: "sick", 8: "well" }))).toEqual([january(8), january(9), january(10)]);
    expect(easyDays(said({ 5: "sick" }))).toEqual([]);
  });
});
