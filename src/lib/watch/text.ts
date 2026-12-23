import { isIsoDay } from "@/lib/dates";

/**
 * Shared pieces for reading Vietnamese Huawei Health screenshots.
 *
 * Values are found by position relative to their label, because the app lays
 * them out as tiles and table rows. All coordinates are fractions of the image
 * width, so phones with other screen sizes read the same.
 */
export type TextBox = { text: string; x0: number; y0: number; x1: number; y1: number };

/** Day and month as printed; the year is missing on some screens. */
export type PrintedDate = { day: number; month: number; year: number | null };

/** One reading of one value. `exact` is false when a digit had to be guessed from a look-alike letter. */
export type Reading<Value> = { value: Value; exact: boolean };

/**
 * Lower-case text without diacritics. Works character by character, so an index
 * in the result is the same index in the original.
 */
export function fold(text: string): string {
  return Array.from(text, (char) => {
    if (char === "Đ" || char === "đ") return "d";
    return char.normalize("NFD").charAt(0).toLowerCase();
  }).join("");
}

/** Characters the recogniser returns for a digit, after folding. */
export const DIGIT = "[0-9odsatlib?|$]";

/**
 * Bold digits often come back as Vietnamese letters: 5 as "Đ", 6 as "ó" or "ồ".
 * An o with a tone mark is a 6; a plain one is a 0.
 */
function toDigit(char: string): string | null {
  if (/\d/.test(char)) return char;
  const base = fold(char);
  if (base === "o") return char.toLowerCase() === "o" ? "0" : "6";
  const lookAlikes: Record<string, string> = { d: "5", s: "5", $: "5", a: "4", t: "1", l: "1", i: "1", "|": "1", b: "8", "?": "9" };
  return lookAlikes[base] ?? null;
}

export function toNumber(raw: string): Reading<number> | null {
  const digits = Array.from(raw, toDigit);
  if (digits.length === 0 || digits.includes(null)) return null;
  return { value: Number(digits.join("")), exact: /^\d+$/.test(raw) };
}

const SEPARATOR = "[.,:'\"“”‘’`´-]";

/**
 * The digits at the start of a value without its separators and unit, such as
 * "1240" for "1 .240 kcal". Separators are dropped because the recogniser often
 * loses them; the caller knows how many decimals its value has.
 */
export function leadingDigits(raw: string): { digits: string; exact: boolean } | null {
  const numeric = new RegExp(`^(?:${DIGIT}|${SEPARATOR})+`);
  let digits = "";
  let exact = true;
  for (const token of raw.trim().split(/\s+/)) {
    const part = token.slice(0, numeric.exec(fold(token))?.[0].length ?? 0);
    // Without a real digit this is the unit or a stray mark, not a number.
    if (!/\d/.test(part)) {
      if (digits === "") continue;
      break;
    }
    for (const char of part) {
      if (new RegExp(SEPARATOR).test(char)) continue;
      if (!/\d/.test(char)) exact = false;
      digits += toDigit(char) ?? "";
    }
    if (part.length < token.length) break;
  }
  return digits === "" ? null : { digits, exact };
}

const centerX = (box: TextBox) => (box.x0 + box.x1) / 2;
const centerY = (box: TextBox) => (box.y0 + box.y1) / 2;

/** Same left edge (tiles) or same center (headline numbers). */
function sameColumn(a: TextBox, b: TextBox): boolean {
  return Math.abs(a.x0 - b.x0) < 0.03 || Math.abs(centerX(a) - centerX(b)) < 0.04;
}

const NEARBY = 0.09;

export function isAt(place: "below" | "right" | "above", label: TextBox, box: TextBox): boolean {
  if (box === label) return false;
  if (place === "right") return box.x0 > label.x1 && Math.abs(centerY(box) - centerY(label)) < 0.035;
  const gap = place === "below" ? box.y0 - label.y1 : label.y0 - box.y1;
  return gap > -0.01 && gap < NEARBY && sameColumn(label, box);
}

/** Splits a recognised line into boxes wherever `isGap` says two neighbouring words belong apart. */
export function splitLine(words: readonly TextBox[], isGap: (left: TextBox, right: TextBox) => boolean): TextBox[] {
  const parts: TextBox[] = [];
  for (const word of [...words].sort((a, b) => a.x0 - b.x0)) {
    const last = parts.at(-1);
    if (last && !isGap(last, word)) {
      last.text += ` ${word.text}`;
      last.x1 = Math.max(last.x1, word.x1);
      last.y0 = Math.min(last.y0, word.y0);
      last.y1 = Math.max(last.y1, word.y1);
    } else {
      parts.push({ ...word });
    }
  }
  return parts;
}

export function toIsoDay({ day, month, year }: PrintedDate, maxDay: string): string | null {
  const iso = (y: number) => `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (year !== null) return isIsoDay(iso(year)) && iso(year) <= maxDay ? iso(year) : null;
  // Without a year it is the latest such day that is not in the future.
  const thisYear = Number(maxDay.slice(0, 4));
  return [iso(thisYear), iso(thisYear - 1)].find((value) => isIsoDay(value) && value <= maxDay) ?? null;
}

export function mostCommon<T>(values: readonly T[]): T | null {
  let best: T | null = null;
  let bestCount = 0;
  for (const value of values) {
    const count = values.filter((other) => other === value).length;
    if (count > bestCount) [best, bestCount] = [value, count];
  }
  return best;
}

/** Settles on one value: more and cleaner readings win. `sure` when every clean reading agrees with it. */
export function settle<Value>(readings: readonly Reading<Value>[]): { value: Value; sure: boolean } {
  const score = new Map<Value, number>();
  for (const { value, exact } of readings) score.set(value, (score.get(value) ?? 0) + (exact ? 2 : 1));
  const [value] = [...score.entries()].reduce((best, entry) => (entry[1] > best[1] ? entry : best));
  const exactValues = new Set(readings.filter((reading) => reading.exact).map((reading) => reading.value));
  return { value, sure: exactValues.size === 1 && exactValues.has(value) };
}

export function groupBy<Item, Key>(items: readonly Item[], keyOf: (item: Item) => Key): Map<Key, Item[]> {
  const groups = new Map<Key, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
