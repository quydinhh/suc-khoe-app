import { addDays } from "@/lib/dates";

type Day = { day: string; busy: boolean };

export type DaysOff = {
  /** The last of the days off in a row. */
  until: string;
  /** The days it could go on to in one step. */
  more: string[];
};

const ONE_STEP_DAYS = 7;
/** From here on the owner is away or taking a real break, not missing a day. */
const LONG_BREAK_DAYS = 3;

/** The days off in a row from `day` on, or null when it is not one. `last` is the last day that can be changed. Pure. */
export function daysOffFrom(day: string, rows: readonly Day[], last: string): DaysOff | null {
  const off = new Set(rows.filter((row) => row.busy).map((row) => row.day));
  if (!off.has(day)) return null;
  let until = day;
  while (off.has(addDays(until, 1))) until = addDays(until, 1);
  const more = Array.from({ length: ONE_STEP_DAYS }, (_, index) => addDays(until, index + 1)).filter((next) => next <= last);
  return { until, more };
}

/** Whether `day` is part of a longer break. `rows` have to reach two days to either side. Pure. */
export function isLongBreak(day: string, rows: readonly Day[]): boolean {
  const off = new Set(rows.filter((row) => row.busy).map((row) => row.day));
  if (!off.has(day)) return false;
  let days = 1;
  for (const step of [-1, 1]) for (let next = addDays(day, step); off.has(next); next = addDays(next, step)) days += 1;
  return days >= LONG_BREAK_DAYS;
}
