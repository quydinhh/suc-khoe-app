import { limitsAllow, type ActivityKey, type ActivityMetrics, type CardioSession } from "@/lib/activity-form";
import type { Session } from "@/lib/plan/sessions";
import {
  fold,
  groupBy,
  isAt,
  leadingDigits,
  mostCommon,
  settle,
  splitLine,
  toIsoDay,
  type PrintedDate,
  type Reading,
  type TextBox,
} from "./text";

/**
 * Turns the text of a shared Huawei Health workout picture into numbers: the
 * long image with the summary card on top and the heart rate charts below it.
 */
export type ActivityKind = "football" | "run" | "other";

type Candidate = Reading<number> & { key: ActivityKey };

/** What one recognition pass of one picture says. */
export type ActivityPass = {
  kind: ActivityKind;
  date: PrintedDate | null;
  /** Not exact when the hour has one digit: the pale first one gets lost easily. */
  startTime: Reading<string> | null;
  candidates: Candidate[];
};

export type ActivityReading = {
  kind: ActivityKind;
  /** Null when the date could not be read. */
  day: string | null;
  startTime: string | null;
  metrics: Partial<ActivityMetrics>;
  /** What to compare with the picture before saving. */
  review: (ActivityKey | "startTime")[];
};

const TITLES: readonly { kind: ActivityKind; pattern: RegExp }[] = [
  { kind: "football", pattern: /^bong da/ },
  { kind: "run", pattern: /^chay / },
  { kind: "other", pattern: /^(?:di bo|dap xe|leo nui|dien kinh|tap |may )/ },
];

/**
 * What a picture is saved as unless the owner says otherwise. A run is whatever
 * that day's plan had; without a plan, an indoor run stands in for a match.
 * Another sport is never that run: its speed would set the next one's.
 */
export function sessionFor(kind: ActivityKind, planned: Session | undefined): CardioSession {
  if (kind === "football") return "football";
  if (kind === "other" || planned === "zone2") return "zone2";
  return "match_sim";
}

/** The summary card holds the title and the headline number within this height. */
const HEADER = 0.42;

/** Splits a line where the gap is wide for its letters, which separates an icon from the label next to it. */
export function splitTiles(words: readonly TextBox[]): TextBox[] {
  return splitLine(words, (left, right) => {
    const height = Math.min(left.y1 - left.y0, right.y1 - right.y0);
    return right.x0 - left.x1 >= Math.min(0.055, Math.max(0.023, height * 0.85));
  });
}

type Reader = (raw: string) => Reading<number> | null;

/** A number the app always prints with `decimals` decimals, so a lost comma does no harm. */
function fixed(decimals: number): Reader {
  return (raw) => {
    const found = leadingDigits(raw);
    if (!found || found.digits.length <= decimals) return null;
    return { value: Number(found.digits) / 10 ** decimals, exact: found.exact };
  };
}

const whole = fixed(0);

/** "01:10:45", with or without its colons, in minutes. */
const duration: Reader = (raw) => {
  const found = leadingDigits(raw);
  const parts = /^(\d{2})(\d{2})(\d{2})$/.exec(found?.digits ?? "");
  if (!found || !parts) return null;
  const [hours, minutes, seconds] = parts.slice(1).map(Number);
  if (minutes > 59 || seconds > 59) return null;
  return { value: Math.round(hours * 60 + minutes + seconds / 60), exact: found.exact };
};

/** A pace such as 7'30" per kilometer, as km/h. */
const paceAsSpeed: Reader = (raw) => {
  const found = leadingDigits(raw);
  const parts = /^(\d{1,2})(\d{2})$/.exec(found?.digits ?? "");
  if (!found || !parts || Number(parts[2]) > 59) return null;
  const seconds = Number(parts[1]) * 60 + Number(parts[2]);
  return seconds === 0 ? null : { value: Math.round(36000 / seconds) / 10, exact: found.exact };
};

/** "9 phút", or "Dưới 1 phút" which counts as nothing. */
const zoneMinutes: Reader = (raw) => (/^duoi/.test(fold(raw.trim())) ? { value: 0, exact: true } : whole(raw));

type Rule = { key: ActivityKey; label: RegExp; place: "below" | "right"; read: Reader; within?: RegExp };

const HEART_RATE_SECTION = /^nhip tim \(/;

const RULES: readonly Rule[] = [
  { key: "durationMinutes", label: /^thoi luong$/, place: "below", read: duration },
  { key: "distanceKm", label: /khoang cach$/, place: "below", read: fixed(2) },
  { key: "calories", label: /^tong luong calo$/, place: "below", read: whole },
  { key: "activeCalories", label: /^hoat dong$/, place: "below", read: whole },
  { key: "avgHr", label: /^nhip tim trung binh$/, place: "below", read: whole },
  { key: "maxHr", label: /^toi da$/, place: "below", read: whole, within: HEART_RATE_SECTION },
  { key: "aerobicEffect", label: /tap luyen ua khi$/, place: "below", read: fixed(1) },
  { key: "anaerobicEffect", label: /tap luyen ky khi$/, place: "below", read: fixed(1) },
  { key: "recoveryHours", label: /^thoi gian phuc hoi$/, place: "right", read: whole },
  { key: "zone5Minutes", label: /^\W*ky khi nang cao$/, place: "right", read: zoneMinutes },
  { key: "zone4Minutes", label: /^\W*ky khi co ban$/, place: "right", read: zoneMinutes },
  { key: "zone3Minutes", label: /^\W*nguong lactate$/, place: "right", read: zoneMinutes },
  { key: "zone2Minutes", label: /^\W*ua khi nang cao$/, place: "right", read: zoneMinutes },
  { key: "zone1Minutes", label: /^\W*ua khi co ban$/, place: "right", read: zoneMinutes },
  { key: "topSpeed", label: /^nhanh nhat$/, place: "below", read: paceAsSpeed },
];

/** A label this far below its section heading still belongs to the section. */
const SECTION_HEAD = 0.15;

function recoveryPulse(boxes: readonly TextBox[]): Candidate[] {
  const label = boxes.find((box) => /^bat dau.*ket thuc$/.test(fold(box.text.trim())));
  if (!label) return [];
  for (const box of boxes) {
    if (!isAt("below", label, box)) continue;
    const [end, after] = box.text.split("/").map(whole);
    if (end && after) return [{ key: "hrEnd", ...end }, { key: "hrAfter", ...after }];
  }
  return [];
}

/** The large number under the title: total calories for football, distance for a run. */
function headline(boxes: readonly TextBox[], title: TextBox, kind: ActivityKind): Candidate[] {
  const box = boxes.find(
    (candidate) => candidate.y0 > title.y0 && candidate.y0 < HEADER && candidate.x0 < 0.12 && candidate.y1 - candidate.y0 > 0.05,
  );
  if (!box) return [];
  const isCalories = kind === "football" || /kcal/.test(fold(box.text));
  const found = isCalories ? whole(box.text) : fixed(2)(box.text);
  return found ? [{ key: isCalories ? "calories" : "distanceKm", ...found }] : [];
}

/** One recognition pass, or null when the picture does not show a workout. Pure. */
export function readActivity(boxes: readonly TextBox[]): ActivityPass | null {
  const titled = boxes.flatMap((box) => {
    if (box.y0 > HEADER || box.x0 > 0.15) return [];
    const kind = TITLES.find(({ pattern }) => pattern.test(fold(box.text.trim())))?.kind;
    return kind ? [{ box, kind }] : [];
  })[0];
  if (!titled) return null;
  const { box: title, kind } = titled;

  const printed = boxes
    .filter((box) => box.y0 < HEADER)
    .map((box) => /(\d{1,2}):(\d{2})\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(box.text))
    .find((match) => match !== null);

  const candidates: Candidate[] = [...headline(boxes, title, kind), ...recoveryPulse(boxes)];
  for (const rule of RULES) {
    const heading = rule.within ? boxes.find((box) => rule.within?.test(fold(box.text.trim()))) : null;
    if (rule.within && !heading) continue;
    for (const label of boxes) {
      if (!rule.label.test(fold(label.text).trim())) continue;
      if (heading && (label.y0 < heading.y0 || label.y0 > heading.y1 + SECTION_HEAD)) continue;
      for (const box of boxes) {
        const found = isAt(rule.place, label, box) ? rule.read(box.text) : null;
        if (found) candidates.push({ key: rule.key, ...found });
      }
    }
  }

  return {
    kind,
    date: printed ? { day: Number(printed[3]), month: Number(printed[4]), year: Number(printed[5]) } : null,
    startTime: printed && Number(printed[1]) < 24 ? { value: `${printed[1].padStart(2, "0")}:${printed[2]}`, exact: printed[1].length === 2 } : null,
    candidates: candidates.filter(({ key, value }) => limitsAllow(key, value)),
  };
}

/** Combines all passes over one picture. Pure. */
export function combineActivity(passes: readonly ActivityPass[], maxDay: string): ActivityReading | null {
  const candidates = passes.flatMap((pass) => pass.candidates);
  const kind = mostCommon(passes.map((pass) => pass.kind));
  if (kind === null || candidates.length === 0) return null;

  const settled = new Map(
    [...groupBy(candidates, (candidate) => candidate.key)].map(([key, readings]) => [key, settle<number>(readings)]),
  );
  const value = (key: ActivityKey) => settled.get(key)?.value;
  const doubt = (...keys: ActivityKey[]) => {
    for (const key of keys) {
      const entry = settled.get(key);
      if (entry) entry.sure = false;
    }
  };

  // Numbers that contradict each other were not all read correctly.
  const [avg, max, end, after, minutes] = [value("avgHr"), value("maxHr"), value("hrEnd"), value("hrAfter"), value("durationMinutes")];
  if (avg !== undefined && max !== undefined && avg > max) doubt("avgHr", "maxHr");
  if (max !== undefined && end !== undefined && end > max) doubt("maxHr", "hrEnd");
  if (end !== undefined && after !== undefined && after > end) doubt("hrEnd", "hrAfter");
  const zones = (["zone1Minutes", "zone2Minutes", "zone3Minutes", "zone4Minutes", "zone5Minutes"] as const).map((key) => value(key) ?? 0);
  if (minutes !== undefined && zones.reduce((sum, zone) => sum + zone, 0) > minutes + 5) {
    doubt("durationMinutes", "zone1Minutes", "zone2Minutes", "zone3Minutes", "zone4Minutes", "zone5Minutes");
  }

  const startTimes = passes.flatMap((pass) => pass.startTime ?? []);
  const startTime = startTimes.length > 0 ? settle(startTimes) : null;
  // One digit in every pass is how a morning may be printed. Only clean readings that differ are a reason to ask.
  const isTimeUnsure = startTimes.some(({ exact }) => exact) && !startTime?.sure;

  return {
    kind,
    day: mostCommon(passes.flatMap((pass) => (pass.date ? (toIsoDay(pass.date, maxDay) ?? []) : []))),
    startTime: startTime?.value ?? null,
    metrics: Object.fromEntries([...settled].map(([key, entry]) => [key, entry.value])),
    review: [...[...settled].flatMap(([key, { sure }]) => (sure ? [] : [key])), ...(isTimeUnsure ? (["startTime"] as const) : [])],
  };
}
