import type { Sex } from "@/lib/profile-form";
import { daysBetween } from "@/lib/dates";

export type Weight = { day: string; kg: number };

/** Up to a year off: only the year of birth is known. */
const ageOn = (day: string, birthYear: number) => Number(day.slice(0, 4)) - birthYear;

/** The usual highest heart rate at an age (Tanaka et al. 2001). One person in three is more than 10 beats off. */
export const maxHrByAge = (birthYear: number, day: string) => Math.round(208 - 0.7 * ageOn(day, birthYear));

/** Kilocalories a body burns in a day of rest (Mifflin et al. 1990), to the nearest 50 because it is no closer than that. */
export function restingEnergy({ kg, heightCm, birthYear, sex }: { kg: number; heightCm: number; birthYear: number; sex: Sex }, day: string): number {
  const energy = 10 * kg + 6.25 * heightCm - 5 * ageOn(day, birthYear) + (sex === "male" ? 5 : -161);
  return Math.round(energy / 50) * 50;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

/** A weight this old no longer describes the body on a day. Trends look back as far. */
export const WEIGHT_DAYS = 28;
/** Fewer or closer weigh-ins mostly show water and meals. */
const MIN_WEIGHTS = 3;
const MIN_DAYS = 10;
/** A smaller change is within what the scale moves by itself. */
const CLEAR_KG = 0.5;
/** Losing more of the body weight than this in a week costs muscle (Garthe et al. 2011). */
export const FASTEST_LOSS = 0.007;

/** `change` in kg over `days`, 0 while it is too small to tell. */
export type WeightTrend = { change: number; days: number; tooFast: boolean };

/** Where the weight went over the last four weeks of weighing, or null while that cannot be told. `weights` are oldest first. */
export function weightTrend(weights: readonly Weight[]): WeightTrend | null {
  const latest = weights.at(-1);
  if (!latest) return null;
  const recent = weights.filter(({ day }) => daysBetween(day, latest.day) <= WEIGHT_DAYS);
  const days = daysBetween(recent[0].day, latest.day);
  if (recent.length < MIN_WEIGHTS || days < MIN_DAYS) return null;

  // A line through all of them, because the first and the last can each be a kilogram off.
  const points = recent.map(({ day, kg }) => ({ x: daysBetween(recent[0].day, day), y: kg }));
  const mean = (read: (point: { x: number; y: number }) => number) => points.reduce((sum, point) => sum + read(point), 0) / points.length;
  const [mx, my] = [mean(({ x }) => x), mean(({ y }) => y)];
  const perDay = mean(({ x, y }) => (x - mx) * (y - my)) / mean(({ x }) => (x - mx) ** 2);
  const change = Math.round(perDay * days * 10) / 10;
  if (Math.abs(change) < CLEAR_KG) return { change: 0, days, tooFast: false };
  return { change, days, tooFast: -perDay * 7 > latest.kg * FASTEST_LOSS };
}

/** The weight closest to a day, or null when none is recent enough to stand for it. */
export function weightNear(weights: readonly Weight[], day: string): number | null {
  const distance = (weight: Weight) => Math.abs(daysBetween(weight.day, day));
  const near = weights.filter((weight) => distance(weight) <= WEIGHT_DAYS);
  return near.length === 0 ? null : near.reduce((best, weight) => (distance(weight) < distance(best) ? weight : best)).kg;
}
