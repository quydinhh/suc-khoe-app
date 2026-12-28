import type { LoggerOption } from "./logger-options";
import { totalWeight, type Load } from "./loads";
import { formatKg, warmupSets, type LoggedSet } from "./progression";
import type { LiftProgress } from "./workout-flow";

/** A row of the set table. `done` rows are saved; the others are only proposals. */
export type Row = { kg: string; amount: string; done: boolean; at: string | null; warmup: boolean };
export type Entry = { rows: Row[]; rir: number | null };

const MAX_KG = 500;
const MAX_AMOUNT = 600;
/** The smallest plates there are. */
const KG_GRID = 0.25;
/** A weight this far off the last one is worth a second look. */
const ODD_SHARE = 0.4;

export const toText = (value: number | null) => (value === null ? "" : String(value).replace(".", ","));

export function toValue(text: string): number | null {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() === "" || !Number.isFinite(value) ? null : value;
}

export const unitOf = (load: Load) => (load.kind === "hold" ? "giây" : "lần");

export function warmupRows(kg: number | null, load: Load): Row[] {
  return warmupSets(kg, load).map((set) => ({ kg: toText(set.kg), amount: toText(set.amount), done: false, at: null, warmup: true }));
}

/** The table to start from: what is saved, then what is proposed for the rest. */
export function firstEntry(option: Pick<LoggerOption, "load" | "sets" | "kg" | "amount" | "warmsUp" | "saved">): Entry {
  const saved = (option.saved?.sets ?? []).map((set): Row => ({ kg: toText(set.kg), amount: toText(set.amount), done: true, at: set.at, warmup: set.warmup ?? false }));
  const main = saved.filter((row) => !row.warmup);
  const warmedUp = saved.length - main.length;
  const warmups = main.length === 0 && (option.warmsUp || warmedUp > 0) ? warmupRows(option.kg, option.load).slice(warmedUp) : [];
  const kg = main.at(-1)?.kg ?? toText(option.kg);
  const open = Array.from({ length: Math.max(0, option.sets - main.length) }, (): Row => ({ kg, amount: toText(option.amount), done: false, at: null, warmup: false }));
  return { rows: [...saved, ...warmups, ...open], rir: option.saved?.rir ?? null };
}

/** "Hiệp 2" or "Khởi động 1": warm-up and main sets are counted apart. */
export function rowName(rows: readonly Row[], index: number): string {
  const { warmup } = rows[index];
  const number = rows.slice(0, index + 1).filter((row) => row.warmup === warmup).length;
  return `${warmup ? "Khởi động" : "Hiệp"} ${number}`;
}

/** The row to do next, or null once every main set is done. Warm-up sets that were passed over are not asked for again. */
export function nextRow(rows: readonly Row[]): number | null {
  const open = rows.flatMap((row, index) => (row.done ? [] : [index]));
  const main = open.filter((index) => !rows[index].warmup);
  if (main.length === 0) return null;
  const latest = rows.findLastIndex((row) => row.done);
  return open.find((index) => index > latest) ?? main[0];
}

/** How far a lift is, judged from its sets. A hold has no question about how many more were possible. */
export function progressOf({ rows, rir }: Entry, load: Load): Pick<LiftProgress, "done" | "asks" | "lastSetAt"> {
  const main = rows.filter((row) => !row.warmup);
  const done = main.length > 0 && main.every((row) => row.done);
  const times = rows.flatMap((row) => (row.done && row.at ? [row.at] : []));
  return { done, asks: done && load.kind !== "hold" && rir === null, lastSetAt: times.sort().at(-1) ?? null };
}

/** What is wrong with a row, or null when it can be saved. */
export function rowProblem(row: Row, load: Load): string | null {
  if (load.kind === "weight") {
    if (row.kg.trim() === "") return "Chưa nhập số kí.";
    const kg = toValue(row.kg);
    if (kg === null || kg < 0 || kg > MAX_KG) return `Số kí phải từ 0 đến ${MAX_KG}.`;
    if (kg % KG_GRID !== 0) return `Số kí đi theo nấc 0,25. Gần nhất là ${toText(Math.round(kg / KG_GRID) * KG_GRID)}.`;
  }
  if (row.amount.trim() === "") return `Chưa nhập số ${unitOf(load)}.`;
  const amount = toValue(row.amount);
  if (amount === null || !Number.isInteger(amount) || amount < 1 || amount > MAX_AMOUNT) return `Số ${unitOf(load)} phải là số nguyên từ 1 đến ${MAX_AMOUNT}.`;
  return null;
}

/** The first finished row that cannot be saved. Nothing may be sent until it is put right: it would drop or empty a saved set. */
export function brokenRow(rows: readonly Row[], load: Load): number | null {
  const index = rows.findIndex((row) => row.done && rowProblem(row, load) !== null);
  return index === -1 ? null : index;
}

/** The finished rows as they are stored. Check them with `brokenRow` first. */
export function finishedSets(rows: readonly Row[], load: Load): LoggedSet[] {
  return rows
    .filter((row) => row.done)
    .map((row) => ({
      kg: load.kind === "weight" ? toValue(row.kg) : null,
      amount: toValue(row.amount) as number,
      at: row.at,
      ...(row.warmup ? { warmup: true as const } : {}),
    }));
}

/** Asks about a main set far off both the last weight and the proposed one. Only a question: the owner may mean it. */
export function oddWeight(row: Row, { lastKg, kg: proposed }: Pick<LoggerOption, "lastKg" | "kg">, load: Load): string | null {
  const kg = toValue(row.kg);
  if (!row.done || row.warmup || load.kind !== "weight" || kg === null || lastKg === null) return null;
  const isFar = (from: number) => {
    const usual = totalWeight(from, load);
    // One or two steps can be a large share of a small weight.
    return Math.abs(totalWeight(kg, load) - usual) > usual * ODD_SHARE && Math.abs(kg - from) > 2 * load.step;
  };
  if (!isFar(lastKg) || (proposed !== null && !isFar(proposed))) return null;
  return `Đúng là ${formatKg(kg)}? Lần trước ${formatKg(lastKg)}.`;
}
