import { describe, expect, it } from "vitest";
import { combineActivity, readActivity, sessionFor } from "./activity";
import type { TextBox } from "./text";

// Made-up numbers laid out like a shared Huawei Health workout, in thousandths
// of the picture's width as [text, left, top, right, bottom].
type Line = [text: string, x0: number, y0: number, x1: number, y1: number];

const boxes = (lines: Line[]): TextBox[] =>
  lines.map(([text, x0, y0, x1, y1]) => ({ text, x0: x0 / 1000, y0: y0 / 1000, x1: x1 / 1000, y1: y1 / 1000 }));

const TODAY = "2026-11-20";
const readOne = (lines: Line[], maxDay = TODAY) => {
  const pass = readActivity(boxes(lines));
  return pass && combineActivity([pass], maxDay);
};

const ZONES: Line[] = [
  ["® Ky khí nâng cao", 312, 2653, 543, 2681],
  ["Dưới 1 phút", 726, 2653, 846, 2681],
  ["Ky khí cơ bản", 344, 2723, 511, 2751],
  ["21 phút", 726, 2723, 821, 2751],
  ["Ngưỡng lactate", 344, 2793, 539, 2821],
  ["12 phút", 727, 2793, 822, 2821],
  ["Ưa khí nâng cao", 343, 2859, 546, 2891],
  ["22 phút", 727, 2862, 822, 2891],
  ["® Ưa khí cơ bản", 312, 2929, 513, 2953],
  ["10 phút", 726, 2932, 806, 2960],
];

const MATCH: Line[] = [
  ["HUAWEI WATCH", 285, 101, 716, 128],
  ["Bóng đá", 80, 253, 226, 293],
  ["20:05 14/11/2026", 681, 357, 920, 395],
  ["1 .240 kcal", 84, 311, 396, 382],
  ["Thời lượng", 575, 474, 730, 506],
  ["hoạt động", 142, 474, 291, 506],
  ["960 kcal", 141, 521, 302, 571],
  ["01:10-45", 577, 521, 792, 564],
  ["mi) Khoảng cách", 67, 640, 330, 697],
  ["645 km", 142, 692, 304, 743],
  ["Nhịp tim trung bình", 578, 813, 863, 846],
  ["161 nhịp/phút", 579, 862, 828, 908],
  ["Mức độ căng thẳng khi tập luyện ưa khí", 56, 1156, 682, 1197],
  ["4,1", 55, 1234, 135, 1287],
  ["Mức độ căng thẳng khi tập luyện ky khí", 56, 1500, 679, 1541],
  ["35", 56, 1577, 129, 1631],
  ["Thời gian phục hồi", 53, 1745, 364, 1788],
  ["60 giờ", 863, 1753, 945, 1782],
  ["Nhịp tim (nhịp/phút)", 59, 1924, 391, 1968],
  ["Nhịp tim trung bình", 144, 2025, 402, 2054],
  ["Tối đa", 686, 2025, 765, 2047],
  ["161", 215, 2073, 325, 2127],
  ["184", 669, 2072, 788, 2127],
  ...ZONES,
  ["Giảm", 240, 3223, 305, 3245],
  ["Bắt đầu / Kết thúc", 608, 3218, 847, 3245],
  ["20", 236, 3270, 313, 3326],
  ["165/125", 576, 3270, 881, 3326],
];

const RUN: Line[] = [
  ["Chạy trong nhà", 78, 253, 353, 293],
  ["18:30 2/11/2026", 681, 357, 920, 395],
  ["5.20.", 80, 312, 322, 398],
  ["Thời lượng", 141, 474, 295, 507],
  ["00:40:20", 141, 521, 365, 565],
  ["Tổng lượng calo", 575, 469, 810, 507],
  ["310 kcal", 577, 521, 736, 572],
  ["Nhịp tim trung bình", 142, 1152, 428, 1185],
  ["140 nhịp/phút", 144, 1201, 393, 1248],
  ["Nhanh nhất", 578, 1152, 728, 1185],
  ["7'30\" /km", 578, 1201, 761, 1248],
];

describe("readActivity", () => {
  it("reads every number of a match, with commas and colons lost by the recogniser", () => {
    expect(readOne(MATCH)).toEqual({
      kind: "football",
      day: "2026-11-14",
      startTime: "20:05",
      metrics: {
        durationMinutes: 71,
        distanceKm: 6.45,
        calories: 1240,
        activeCalories: 960,
        avgHr: 161,
        maxHr: 184,
        aerobicEffect: 4.1,
        anaerobicEffect: 3.5,
        recoveryHours: 60,
        zone5Minutes: 0,
        zone4Minutes: 21,
        zone3Minutes: 12,
        zone2Minutes: 22,
        zone1Minutes: 10,
        hrEnd: 165,
        hrAfter: 125,
      },
      review: [],
    });
  });

  it("reads the distance headline and the best pace of a run", () => {
    expect(readOne(RUN)).toMatchObject({
      kind: "run",
      day: "2026-11-02",
      startTime: "18:30",
      metrics: { distanceKm: 5.2, durationMinutes: 40, calories: 310, avgHr: 140, topSpeed: 8 },
      review: [],
    });
  });

  it("leaves other screens alone", () => {
    expect(readActivity(boxes([["< Chế độ Ngủ", 80, 160, 400, 200], ["7 giờ 32 phút", 370, 560, 630, 620]]))).toBeNull();
  });

  it("leaves the day open when the date is missing or in the future", () => {
    expect(readOne(MATCH.filter(([text]) => !text.includes("2026")))?.day).toBeNull();
    expect(readOne(MATCH, "2026-11-01")?.day).toBeNull();
  });
});

describe("sessionFor", () => {
  it("takes a run for the one that was planned", () => {
    expect(sessionFor("run", "match_sim")).toBe("match_sim");
    expect(sessionFor("run", "zone2")).toBe("zone2");
    expect(sessionFor("run", "strength_a")).toBe("match_sim");
    expect(sessionFor("run", undefined)).toBe("match_sim");
    expect(sessionFor("football", "match_sim")).toBe("football");
  });

  it("never takes another sport for the planned run", () => {
    expect(sessionFor("other", "match_sim")).toBe("zone2");
    expect(sessionFor("other", undefined)).toBe("zone2");
  });
});

describe("combineActivity", () => {
  const change = (from: string, to: string) => MATCH.map((line): Line => (line[0] === from ? [to, line[1], line[2], line[3], line[4]] : line));

  it("lets most passes win and asks for a second look when they differ", () => {
    const passes = [MATCH, MATCH, change("960 kcal", "980 kcal")].map((lines) => readActivity(boxes(lines))!);
    const reading = combineActivity(passes, TODAY);
    expect(reading?.metrics.activeCalories).toBe(960);
    expect(reading?.review).toEqual(["activeCalories"]);
  });

  it("prefers a start time with both digits of the hour", () => {
    const read = (...times: string[]) => {
      const passes = times.map((time) => readActivity(boxes(RUN.map((line): Line => (line[0].startsWith("18:30") ? [`${time} 2/11/2026`, line[1], line[2], line[3], line[4]] : line))))!);
      const { startTime, review } = combineActivity(passes, TODAY)!;
      return { startTime, review };
    };
    expect(read("8:30", "18:30")).toEqual({ startTime: "18:30", review: [] });
    expect(read("6:15", "6:15")).toEqual({ startTime: "06:15", review: [] });
    expect(read("18:30", "13:30", "18:30")).toEqual({ startTime: "18:30", review: ["startTime"] });
  });

  it("flags heart rates and zones that contradict each other", () => {
    expect(readOne(change("184", "154"))?.review).toEqual(expect.arrayContaining(["avgHr", "maxHr"]));
    expect(readOne(change("22 phút", "82 phút"))?.review).toEqual(expect.arrayContaining(["durationMinutes", "zone2Minutes"]));
  });
});
