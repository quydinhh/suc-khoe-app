import { describe, expect, it } from "vitest";
import { describeChanges, noteText } from "./changes";
import type { Session } from "./sessions";

const MONDAY = "2026-12-21";
const usual: Session[] = ["strength_a", "football", "rest", "football", "strength_b", "zone2", "rest"];

describe("describeChanges", () => {
  it("says nothing when the week is unchanged", () => {
    expect(describeChanges(usual, usual, MONDAY)).toEqual([]);
  });

  it("reports a moved session with both dates", () => {
    const after: Session[] = ["strength_a", "football", "rest", "football", "rest", "zone2", "strength_b"];
    expect(describeChanges(usual, after, MONDAY)).toEqual([
      "Strength B chuyển từ Thứ Sáu 25/12 sang Chủ Nhật 27/12.",
    ]);
  });

  it("leaves out what the owner has just been told", () => {
    const after: Session[] = ["strength_a", "football", "zone2", "football", "strength_b", "rest", "rest"];
    expect(describeChanges(usual, after, MONDAY, 2)).toEqual(["Zone 2 + giãn cơ chuyển từ Thứ Bảy 26/12 sang Thứ Tư 23/12."]);
    const extra: Session[] = ["strength_a", "football", "match_sim", "football", "strength_b", "zone2", "rest"];
    expect(describeChanges(usual, extra, MONDAY, 2)).toEqual([]);
  });

  it("reports sessions that were dropped or added, but not matches the owner took out", () => {
    const after: Session[] = ["strength_a", "football", "rest", "rest", "strength_b", "rest", "match_sim"];
    expect(describeChanges(usual, after, MONDAY)).toEqual([
      "Thêm Chạy mô phỏng trận vào Chủ Nhật 27/12.",
      "Bỏ Zone 2 + giãn cơ của Thứ Bảy 26/12, tuần này không còn chỗ phù hợp.",
    ]);
  });
});

describe("noteText", () => {
  it("turns a day index into that week's date", () => {
    expect(noteText({ code: "strength_before_match", day: 0 }, MONDAY, false)).toBe(
      "Thứ Hai 21/12: hôm sau có buổi nặng, tập chân dừng khi còn 3 lần.",
    );
  });

  it("asks for no more than the light week does", () => {
    expect(noteText({ code: "strength_before_match", day: 0 }, MONDAY, true)).toContain("tập chân dừng khi còn 4 lần.");
  });

  it("includes the count for a light week", () => {
    expect(noteText({ code: "few_high_intensity", count: 1 }, MONDAY, false)).toBe(
      "Tuần này chỉ có 1 buổi cường độ cao, mục tiêu là 2.",
    );
  });
});
