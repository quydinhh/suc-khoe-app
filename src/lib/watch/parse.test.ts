import { describe, expect, it } from "vitest";
import { combineReadings, readScreen, splitColumns } from "./parse";
import type { TextBox } from "./text";

// Made-up numbers laid out like Huawei Health. Positions are pixels on a
// 1290 px wide screenshot, as [text, left, top, right, bottom].
type Line = [text: string, x0: number, y0: number, x1: number, y1: number];

const boxes = (lines: Line[]): TextBox[] =>
  lines.map(([text, x0, y0, x1, y1]) => ({ text, x0: x0 / 1290, y0: y0 / 1290, x1: x1 / 1290, y1: y1 / 1290 }));

const TODAY = "2026-11-20";

/** One screenshot read once. */
const readOne = (lines: Line[], maxDay = TODAY) => combineReadings([[readScreen(boxes(lines))]], maxDay);

const NIGHT: Line[] = [
  ["< Chế độ Ngủ", 100, 208, 524, 278],
  ["19 thg 11, 2026", 464, 530, 826, 582],
  ["Giấc ngủ ban đêm", 460, 614, 828, 666],
  ["7 giờ 32 phút", 478, 722, 816, 800],
  ["Tổng thời gian ngủ 7 giờ 57 phút|Giấc ngủ ngắn 25 phút", 70, 884, 1218, 936],
  ["Ngủ chợp mắt 12 phút 03:10-03:22", 310, 970, 982, 1018],
  ["Thức dậy 06:45", 994, 1556, 1202, 1588],
  ["Thời gian đi ngủ 23:08", 90, 1592, 394, 1624],
  ["® Giấc ngủ sâu", 258, 1752, 500, 1794],
  ["® Ngủ chợp mắt", 762, 1752, 1028, 1794],
  ["Âm thanh phát ra khi ngủ", 150, 1978, 496, 2014],
  ["Số lần tỉnh giấc (13/11-19/11)", 630, 2140, 1028, 2174],
  ["9 lần", 1116, 2164, 1180, 2192],
  ["87 điểm", 112, 2134, 328, 2206],
  ["s Giấc ngủ sâu", 428, 2422, 696, 2468],
  ["1 giờ 50 phút", 978, 2430, 1192, 2466],
  ["® Ngủ chợp mắt", 428, 2512, 724, 2558],
  ["4 giờ 20 phút", 998, 2520, 1192, 2556],
  ["Giấc ngủ mắt chuyển động", 472, 2588, 874, 2626],
  ["nhanh (REM sleep)", 474, 2630, 752, 2664],
  ["1 giờ 22 phút", 1000, 2610, 1192, 2646],
];

const TILES: Line[] = [
  ["19 thg 11, 2026", 464, 530, 826, 582],
  ["Số lần tỉnh giấc", 108, 766, 362, 806],
  ["3 lần Cao", 110, 822, 270, 862],
  ["Tham chiếu: 0-1 lần", 108, 894, 380, 916],
  ["Giấc ngủ ban đêm", 110, 1050, 406, 1092],
  ["7 giờ 32 phút Bình thường", 110, 1108, 566, 1154],
  ["Tham chiếu: 6-10 giờ", 108, 1188, 400, 1218],
  ["Giấc ngủ sâu", 694, 1050, 904, 1092],
  ["25% Bình thường", 694, 1108, 990, 1154],
  ["Tính liên tục của giấc", 694, 1344, 1042, 1386],
  ["ngủ sâu", 696, 1392, 822, 1428],
  ["64 điểm", 696, 1444, 900, 1490],
  ["Chất lượng hô hấp", 110, 1652, 416, 1694],
  ["95 điểm Bình thường", 110, 1710, 468, 1756],
  ["Nhịp tim trung bình:", 696, 1656, 1028, 1694],
  ["61 nhịp/phút", 696, 1710, 922, 1754],
  ["Phạm vi cá nhân: 50 - 66 nhịp/phút", 696, 1796, 1172, 1826],
  ["Chỉ số HRV trung bình:", 110, 1952, 484, 1994],
  ["43 mili giây", 112, 2010, 310, 2054],
  ["Phạm vi cá nhân: 38 - 70 mili giây", 110, 2096, 568, 2126],
  ["SpO; trung bình:", 694, 1958, 968, 1994],
  ["97%", 694, 2010, 776, 2048],
  ["Nhịp thở trung bình:", 110, 2258, 446, 2296],
  ["15 nhịp thở/phút", 112, 2312, 402, 2356],
  ["Phạm vi cá nhân: 12 - 17 nhịp thở/", 110, 2362, 584, 2392],
  ["Giấc ngủ ngắn", 694, 2254, 932, 2296],
  ["25 phút", 696, 2312, 836, 2356],
  ["Tổng thời gian ngủ", 108, 2554, 420, 2596],
  ["7 giờ 57 phút", 110, 2612, 352, 2656],
];

const HEART_RATE: Line[] = [
  ["Nhịp tim", 52, 248, 278, 308],
  ["Ngày 19 tháng 11 (Th 5)", 88, 570, 598, 614],
  ["52 - 131", 86, 666, 610, 738],
  ["Phạm vi nhịp tim", 88, 1602, 400, 1644],
  ["52-131nhịp/phút", 880, 1600, 1206, 1644],
  ["Nhịp tim khi nghỉ ngơi", 88, 1782, 504, 1824],
  ["58nhịp/phút", 988, 1780, 1206, 1824],
];

const READINESS: Line[] = [
  ["Tóm tắt dữ liệu", 84, 1124, 376, 1170],
  ["3", 86, 1260, 126, 1312],
  ["83", 1008, 1228, 1078, 1282],
  ["Thay đổi", 84, 1330, 222, 1372],
  ["Trạng thái sẵn sàng", 888, 1336, 1204, 1386],
  ["về thể chất", 956, 1378, 1138, 1412],
];

describe("readScreen on each Huawei Health screen", () => {
  it("reads the night, its stages and the sleep score", () => {
    const result = readOne(NIGHT);
    expect(result.day).toBe("2026-11-19");
    expect(result.metrics).toEqual({
      sleepMinutes: 452,
      napMinutes: 25,
      deepMinutes: 110,
      lightMinutes: 260,
      remMinutes: 82,
      bedTime: "23:08",
      wakeTime: "06:45",
      sleepScore: 87,
    });
    expect(result.review).toEqual([]);
  });

  it("reads the tiles without mistaking reference ranges or other scores for values", () => {
    const result = readOne(TILES);
    expect(result.metrics).toEqual({
      sleepMinutes: 452,
      napMinutes: 25,
      awakenings: 3,
      sleepHr: 61,
      hrvMs: 43,
      spo2: 97,
      respRate: 15,
    });
  });

  it("takes the resting heart rate, not the day's range", () => {
    expect(readOne(HEART_RATE)).toMatchObject({ day: "2026-11-19", metrics: { restingHr: 58 } });
  });

  it("takes the readiness score above its label", () => {
    expect(readOne(READINESS)).toMatchObject({ day: null, metrics: { readiness: 83 } });
  });

  it("still finds it when a narrow phone wraps the label", () => {
    const wrapped = READINESS.map((line): Line => (line[0] === "Trạng thái sẵn sàng" ? ["Trạng thái sẵn", 920, 1300, 1170, 1340] : line));
    expect(readOne(wrapped).metrics).toEqual({ readiness: 83 });
  });

  it("finds nothing on the page that explains the readiness score", () => {
    const result = readOne([
      ["< Thông tin liên quan", 92, 236, 744, 296],
      ["Trạng thái sẵn sàng", 84, 442, 912, 548],
      ["Tổng quan", 84, 646, 384, 716],
      ["đêm trong 3 ngày.", 86, 1552, 432, 1594],
      ["Tốt (80 - 89): Phục hồi tốt và tình trạng ổn định.", 84, 2406, 1043, 2455],
    ]);
    expect(result.metrics).toEqual({});
    expect(result.unread).toBe(1);
  });

  it("ignores week views, which show averages", () => {
    const week = TILES.map((line): Line => (line[0].includes("thg") ? ["13 thg 11 - 19 thg 11, 2026", 400, 530, 900, 582] : line));
    expect(readOne(week).metrics).toEqual({});
  });
});

describe("misread digits", () => {
  const hrv = (text: string): Line[] => [
    ["Chỉ số HRV trung bình:", 110, 1952, 484, 1994],
    [text, 112, 2010, 310, 2054],
  ];

  it.each([
    ["óồ mili giây", 66],
    ["ó3 mili giây", 63],
    ["4? mili giây", 49],
    ["D7 mili giây", 57],
  ])("restores %s and asks for a second look", (text, value) => {
    expect(readOne(hrv(text))).toMatchObject({ metrics: { hrvMs: value }, review: ["hrvMs"] });
  });

  it("trusts a guess that a clean reading at another size confirms", () => {
    const passes = [readScreen(boxes(hrv("óồ mili giây"))), readScreen(boxes(hrv("66 mili giây")))];
    expect(combineReadings([passes], TODAY)).toMatchObject({ metrics: { hrvMs: 66 }, review: [] });
  });

  it("asks for a second look when two clean readings disagree", () => {
    const passes = [readScreen(boxes(hrv("66 mili giây"))), readScreen(boxes(hrv("60 mili giây")))];
    expect(combineReadings([passes], TODAY).review).toEqual(["hrvMs"]);
  });

  it("drops values outside the possible range", () => {
    expect(readOne(hrv("660 mili giây")).metrics).toEqual({});
  });

  it("does not turn a night with unreadable hours into minutes", () => {
    const result = readOne([
      ["Giấc ngủ ban đêm", 460, 614, 828, 666],
      ["giờ 32 phút", 478, 722, 816, 800],
    ]);
    expect(result.metrics).toEqual({});
  });
});

describe("sleep stages as a cross-check", () => {
  const replace = (from: string, to: string) => NIGHT.map((line): Line => (line[0] === from ? [to, ...line.slice(1)] as Line : line));

  it("confirms a guessed night when the stages add up to it", () => {
    const result = readOne(replace("7 giờ 32 phút", "7 giờ 3? phút").map((l): Line => (l[0] === "1 giờ 22 phút" ? ["1 giờ 29 phút", l[1], l[2], l[3], l[4]] : l)));
    expect(result.metrics.sleepMinutes).toBe(459);
    expect(result.review).toEqual([]);
  });

  const without = (lines: Line[], ...texts: string[]) => lines.filter(([text]) => !texts.some((part) => text.startsWith(part)));
  const read = (...passes: Line[][]) => combineReadings([passes.map((lines) => readScreen(boxes(lines)))], TODAY);

  it("questions all four numbers when they do not add up", () => {
    const result = readOne(replace("4 giờ 20 phút", "4 giờ 50 phút"));
    expect(result.review.sort()).toEqual(["deepMinutes", "lightMinutes", "remMinutes", "sleepMinutes"]);
  });

  it("fills in a missing night from the stages and marks it", () => {
    const result = readOne(replace("7 giờ 32 phút", "~~"));
    expect(result.metrics.sleepMinutes).toBe(452);
    expect(result.review).toEqual(["sleepMinutes"]);
  });

  it("takes the pass that read the night right, whichever came first", () => {
    const wrong = replace("7 giờ 32 phút", "9 giờ 32 phút");
    for (const passes of [[wrong, NIGHT], [NIGHT, wrong]]) expect(read(...passes)).toMatchObject({ metrics: { sleepMinutes: 452 }, review: [] });
  });

  it("takes the pass that read a stage right", () => {
    const result = read(replace("1 giờ 50 phút", "1 giờ 30 phút"), NIGHT);
    expect(result).toMatchObject({ metrics: { sleepMinutes: 452, deepMinutes: 110 }, review: [] });
  });

  it("corrects a night that every pass misread when the stages fill the time in bed", () => {
    const misread = replace("7 giờ 32 phút", "9 giờ 32 phút").map((line): Line => (line[0] === "Thức dậy 06:45" ? ["Thức dậy 06:40", line[1], line[2], line[3], line[4]] : line));
    expect(read(misread, misread)).toMatchObject({ metrics: { sleepMinutes: 452 }, review: [] });
  });

  it("does not believe a night longer than the time in bed", () => {
    // 23:08 to 06:45 is 7 hours 37 minutes, 5 of them awake.
    const misread = replace("7 giờ 32 phút", "9 giờ 32 phút");
    expect(read(misread).metrics.sleepMinutes).toBe(452);
    expect(read(misread).review).toContain("sleepMinutes");
    expect(read(without(misread, "4 giờ 20")).review).toEqual(["sleepMinutes"]);
  });
});

describe("combineReadings", () => {
  const screen = (lines: Line[]) => [readScreen(boxes(lines))];

  it("merges all screens of a morning", () => {
    const result = combineReadings([NIGHT, TILES, HEART_RATE, READINESS].map(screen), TODAY);
    expect(result).toMatchObject({ day: "2026-11-19", unread: 0, otherDay: 0, review: [] });
    expect(Object.keys(result.metrics)).toHaveLength(15);
  });

  it("leaves out a screenshot of another day", () => {
    const older = HEART_RATE.map((line): Line => (line[0].startsWith("Ngày") ? ["Ngày 12 tháng 11 (Th 5)", 88, 570, 598, 614] : line));
    const result = combineReadings([NIGHT, TILES, older].map(screen), TODAY);
    expect(result.otherDay).toBe(1);
    expect(result.metrics.restingHr).toBeUndefined();
  });

  it("puts a date without a year in the past", () => {
    const newYear = HEART_RATE.map((line): Line => (line[0].startsWith("Ngày") ? ["Ngày 31 tháng 12 (Th 5)", 88, 570, 598, 614] : line));
    expect(readOne(newYear, "2027-01-02").day).toBe("2026-12-31");
  });
});

describe("splitColumns", () => {
  it("separates a label from a value on the far side of the row", () => {
    const words = boxes([
      ["Giấc", 428, 2422, 500, 2468],
      ["ngủ", 512, 2422, 590, 2468],
      ["1", 978, 2430, 990, 2466],
      ["giờ", 1000, 2430, 1050, 2466],
    ]);
    expect(splitColumns(words).map((box) => box.text)).toEqual(["Giấc ngủ", "1 giờ"]);
  });
});
