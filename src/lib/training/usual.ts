import { daysBetween } from "@/lib/dates";

/** What the owner's mornings usually look like, as the lowest and highest ordinary value. */
export type Range = { low: number; high: number };
type Morning = { hrvMs: number | null; restingHr: number | null };
export type Usual = { [K in keyof Morning]: Range | null };

/** Long enough to be steady, short enough to follow the owner's fitness. */
export const USUAL_DAYS = 28;
const MIN_MORNINGS = 14;
/**
 * How many standard deviations away from the middle still count as ordinary. With both numbers needed, this cries
 * wolf about once a month; no study says where the line should be, only that single mornings are noisy (Buchheit 2014).
 */
const WIDTH = 1.5;
/** Brings the median distance from the median to the scale of a standard deviation. */
const TO_SD = 1.4826;
/** A few very alike mornings do not make the next beat unusual. */
const LEAST_SPREAD = { hrvMs: 0.05, restingHr: 1.5 };

function middleOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

/** Medians, so that a number read wrong or a week of being ill hardly moves the range. */
function rangeOf(values: readonly number[], leastSpread: number): [number, number] | null {
  if (values.length < MIN_MORNINGS) return null;
  const middle = middleOf(values);
  const spread = Math.max(leastSpread, TO_SD * middleOf(values.map((value) => Math.abs(value - middle))));
  return [middle - WIDTH * spread, middle + WIDTH * spread];
}

/** The usual ranges before `day`, null while there are too few mornings to tell. */
export function usualBefore(day: string, checkins: readonly ({ day: string } & Morning)[]): Usual {
  const earlier = checkins.filter((row) => row.day < day && daysBetween(row.day, day) <= USUAL_DAYS);
  const known = (key: keyof Morning) => earlier.flatMap((row) => row[key] ?? []);
  // HRV varies by shares of itself, not by a fixed number of milliseconds.
  const hrv = rangeOf(known("hrvMs").map(Math.log), LEAST_SPREAD.hrvMs);
  const pulse = rangeOf(known("restingHr"), LEAST_SPREAD.restingHr);
  return {
    hrvMs: hrv && { low: Math.round(Math.exp(hrv[0])), high: Math.round(Math.exp(hrv[1])) },
    restingHr: pulse && { low: Math.round(pulse[0]), high: Math.round(pulse[1]) },
  };
}

/** Whether HRV is below and the resting heart rate above what is usual. One of them alone happens too often to mean much. */
export function isUnusual(morning: Morning | undefined, { hrvMs, restingHr }: Usual): boolean {
  if (!morning || morning.hrvMs === null || morning.restingHr === null || hrvMs === null || restingHr === null) return false;
  return morning.hrvMs < hrvMs.low && morning.restingHr > restingHr.high;
}
