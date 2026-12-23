import { DURATIONS, NUMBER_LIMITS, type DurationKey, type NumberKey, type WatchMetrics } from "@/lib/checkin-form";
import {
  DIGIT,
  fold,
  groupBy,
  isAt,
  mostCommon,
  settle,
  splitLine,
  toIsoDay,
  toNumber,
  type PrintedDate,
  type Reading,
  type TextBox,
} from "./text";

/** Turns text recognised on Huawei Health's morning screens (sleep, heart rate, readiness) into metrics. */
export type WatchKey = keyof WatchMetrics;
type Value = number | string;
type Found = Reading<Value>;
type Candidate = Found & { key: WatchKey };
export type ScreenReading = { date: PrintedDate | null; candidates: Candidate[] };

type Reader = (raw: string) => Found | null;

/** A number followed by `unit`, such as "61 nhịp/phút". */
function amount(unit: string): Reader {
  const pattern = new RegExp(`(?:^|\\s)(${DIGIT}{1,3})\\s*${unit}`, "d");
  return (raw) => {
    const span = pattern.exec(fold(raw))?.indices?.[1];
    return span ? toNumber(raw.slice(...span)) : null;
  };
}

/** The whole box is one number. Needs one real digit, or any short word would do. */
const bareNumber: Reader = (raw) => {
  const text = raw.trim();
  return new RegExp(`^${DIGIT}{1,3}$`).test(fold(text)) && /\d/.test(text) ? toNumber(text) : null;
};

/** "7 giờ 32 phút", "7 giờ" or "25 phút", in minutes. */
const duration: Reader = (raw) => {
  const text = fold(raw);
  const full = new RegExp(`(?:^|\\s)(${DIGIT}{1,2})\\s*gio(?:\\s*(${DIGIT}{1,2})\\s*phut)?`, "d").exec(text);
  if (full?.indices) {
    const hours = toNumber(raw.slice(...full.indices[1]));
    const mins = full.indices[2] ? toNumber(raw.slice(...full.indices[2])) : { value: 0, exact: true };
    if (!hours || !mins || mins.value > 59) return null;
    return { value: hours.value * 60 + mins.value, exact: hours.exact && mins.exact };
  }
  // The hours were there but unreadable: the minutes alone would be a wrong value.
  if (/gio/.test(text)) return null;
  return amount("phut")(raw);
};

const clock: Reader = (raw) => {
  const match = /(?:^|\s)([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d)/.exec(raw);
  return match ? { value: `${match[1].padStart(2, "0")}:${match[2]}`, exact: true } : null;
};

/** Where a value sits: later in the label's own box, or in a box next to it. */
type Place = "after" | "below" | "right" | "above";
type Rule = { key: WatchKey; label: RegExp; places: readonly Place[]; read: Reader };

const BPM = "nhip\\/phut";

const RULES: readonly Rule[] = [
  { key: "readiness", label: /^trang thai san/, places: ["above"], read: bareNumber },
  { key: "sleepMinutes", label: /^giac ngu ban dem$/, places: ["below"], read: duration },
  { key: "napMinutes", label: /giac ngu ngan/, places: ["after", "below"], read: duration },
  { key: "deepMinutes", label: /giac ngu sau$/, places: ["right"], read: duration },
  { key: "lightMinutes", label: /ngu chop mat$/, places: ["right"], read: duration },
  { key: "remMinutes", label: /rem sleep/, places: ["right"], read: duration },
  { key: "bedTime", label: /thoi gian di ngu/, places: ["after"], read: clock },
  { key: "wakeTime", label: /thuc day/, places: ["after"], read: clock },
  { key: "awakenings", label: /^so lan tinh giac$/, places: ["below"], read: amount("lan") },
  { key: "sleepHr", label: /nhip tim trung binh/, places: ["below", "right"], read: amount(BPM) },
  { key: "hrvMs", label: /hrv trung binh/, places: ["below", "right"], read: amount("mili giay") },
  { key: "spo2", label: /^sp.{1,3} trung binh/, places: ["below", "right"], read: amount("%") },
  { key: "respRate", label: /nhip tho trung binh/, places: ["below", "right"], read: amount("nhip tho") },
  { key: "restingHr", label: /nhip tim khi nghi/, places: ["after", "right", "below"], read: amount(BPM) },
];

/** Reference and personal ranges look like values but are not today's numbers. */
const NOT_A_VALUE = /tham chieu|pham vi/;

function limitsAllow(key: WatchKey, value: Value): boolean {
  if (typeof value === "string") return true;
  if (key in DURATIONS) return value <= 1440;
  const { min, max } = NUMBER_LIMITS[key as NumberKey];
  return value >= min && value <= max;
}

/**
 * The sleep score is a large "87 điểm" without a label of its own. Tiles further
 * down use the same unit for other scores, in smaller type.
 */
function sleepScore(boxes: readonly TextBox[]): Found | null {
  const LARGE = 0.045;
  for (const box of boxes) {
    if (box.y1 - box.y0 < LARGE || !new RegExp(`^${DIGIT}{1,3}\\s*diem$`).test(fold(box.text.trim()))) continue;
    const found = amount("diem")(box.text.trim());
    if (found) return found;
  }
  return null;
}

function printedDate(boxes: readonly TextBox[]): { date: PrintedDate | null; isRange: boolean } {
  for (const box of boxes) {
    const text = fold(box.text);
    // Week and month views print two dates and show averages, not one day's numbers.
    if (/\d{1,2}(?:\s*thg\s*\d{1,2})?(?:,?\s*\d{4})?\s*[-–—]\s*\d{1,2}\s*thg/.test(text)) return { date: null, isRange: true };
    const long = /(\d{1,2})\s*thg\s*(\d{1,2}),?\s*(\d{4})/.exec(text);
    if (long) return { date: { day: Number(long[1]), month: Number(long[2]), year: Number(long[3]) }, isRange: false };
    const short = /^ngay\s*(\d{1,2})\s*thang\s*(\d{1,2})/.exec(text);
    if (short) return { date: { day: Number(short[1]), month: Number(short[2]), year: null }, isRange: false };
  }
  return { date: null, isRange: false };
}

/** Everything one recognition pass of one screenshot says. Pure. */
export function readScreen(boxes: readonly TextBox[]): ScreenReading {
  const { date, isRange } = printedDate(boxes);
  if (isRange) return { date: null, candidates: [] };

  const candidates: Candidate[] = [];
  const add = (key: WatchKey, found: Found | null) => {
    if (found && limitsAllow(key, found.value)) candidates.push({ key, ...found });
    return found !== null;
  };

  const values = boxes.filter((box) => !NOT_A_VALUE.test(fold(box.text)));
  for (const rule of RULES) {
    for (const label of values) {
      const match = rule.label.exec(fold(label.text).trim());
      if (!match) continue;
      const found = rule.places.some((place) => {
        if (place === "after") {
          const text = label.text.trim();
          return add(rule.key, rule.read(text.slice(match.index + match[0].length)));
        }
        return values.some((box) => isAt(place, label, box) && add(rule.key, rule.read(box.text)));
      });
      if (found) break;
    }
  }
  add("sleepScore", sleepScore(values));
  return { date, candidates };
}

/** A gap this wide inside one recognised line separates two columns. */
const COLUMN_GAP = 0.055;

/** Splits a recognised line into one box per column. */
export function splitColumns(words: readonly TextBox[]): TextBox[] {
  return splitLine(words, (left, right) => right.x0 - left.x1 >= COLUMN_GAP);
}

export type WatchReading = {
  /** The day the screenshots show, or null when none of them prints a date. */
  day: string | null;
  metrics: Partial<WatchMetrics>;
  /** Metrics to compare with the screenshot before saving. */
  review: WatchKey[];
  /** Screenshots without a single usable number. */
  unread: number;
  /** Screenshots left out because they show another day than the rest. */
  otherDay: number;
};

/**
 * Combines all passes over all screenshots. `screens` holds one list of passes
 * per screenshot. Pure.
 */
export function combineReadings(screens: readonly (readonly ScreenReading[])[], maxDay: string): WatchReading {
  const read = screens.map((passes) => ({
    day: mostCommon(passes.flatMap((pass) => (pass.date ? (toIsoDay(pass.date, maxDay) ?? []) : []))),
    candidates: passes.flatMap((pass) => pass.candidates),
  }));

  const useful = read.filter((screen) => screen.candidates.length > 0);
  // Later days first, so a tie goes to the most recent one.
  const day = mostCommon(useful.flatMap((screen) => screen.day ?? []).sort((a, b) => b.localeCompare(a)));
  const kept = useful.filter((screen) => screen.day === null || screen.day === day);

  const byKey = groupBy(kept.flatMap((screen) => screen.candidates), (candidate) => candidate.key);
  const settled = new Map([...byKey].map(([key, candidates]) => [key, settle<Value>(candidates)]));
  checkSleepStages(settled);

  return {
    day,
    metrics: Object.fromEntries([...settled].map(([key, { value }]) => [key, value])) as Partial<WatchMetrics>,
    review: [...settled].flatMap(([key, { sure }]) => (sure ? [] : [key])),
    unread: read.length - useful.length,
    otherDay: useful.length - kept.length,
  };
}

/** Deep, light and REM sleep add up to the night, which confirms or questions all four numbers. */
function checkSleepStages(settled: Map<WatchKey, { value: Value; sure: boolean }>): void {
  const stages = (["deepMinutes", "lightMinutes", "remMinutes"] satisfies DurationKey[]).map((key) => settled.get(key));
  if (stages.some((stage) => stage === undefined)) return;
  const sum = stages.reduce((total, stage) => total + Number(stage?.value), 0);
  const night = settled.get("sleepMinutes");
  if (!night) {
    settled.set("sleepMinutes", { value: sum, sure: false });
    return;
  }
  // The app rounds each stage to whole minutes.
  const matches = Math.abs(sum - Number(night.value)) <= 2;
  for (const entry of [...stages, night]) if (entry) entry.sure = matches;
}
