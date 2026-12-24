import { readNumberVi } from "@/lib/activity-form";
import { maxHrByAge } from "@/lib/body";
import { daysBetween, formatDayMonth } from "@/lib/dates";

export const SEXES = ["male", "female"] as const;
export type Sex = (typeof SEXES)[number];
export const SEX_LABEL: Record<Sex, string> = { male: "Nam", female: "Nữ" };

export type ProfileInput = { name: string | null; birthYear: number | null; sex: Sex | null; heightCm: number | null; maxHr: number | null };

/** Allowed range per number. The database holds the same limits. */
export const PROFILE_NUMBERS = {
  heightCm: { label: "Chiều cao", min: 120, max: 220, decimals: 0 },
  maxHr: { label: "Nhịp tim tối đa", min: 120, max: 230, decimals: 0 },
} as const;
export const WEIGHT = { label: "Cân nặng", min: 30, max: 250, decimals: 1 } as const;

const MAX_NAME = 40;
/** None of the estimates by age hold for a child, and a two-digit year is a slip. */
const AGES = { min: 15, max: 100 };

type Parsed<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const textOf = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
};

/** Every field may stay empty: each one only adds to what the app can work out. */
export function parseProfileForm(formData: FormData, today: string): Parsed<ProfileInput> {
  const errors: string[] = [];
  const read = (name: string, range: { label: string; min: number; max: number; decimals: number }) => {
    const text = textOf(formData, name);
    const value = readNumberVi(text, range);
    if (text !== "" && value === null) errors.push(`${range.label} phải là số từ ${range.min} đến ${range.max}.`);
    return value;
  };
  const year = Number(today.slice(0, 4));
  const name = textOf(formData, "name");
  if (name.length > MAX_NAME) errors.push(`Tên tối đa ${MAX_NAME} ký tự.`);
  const value = {
    name: name || null,
    birthYear: read("birthYear", { label: "Năm sinh", min: year - AGES.max, max: year - AGES.min, decimals: 0 }),
    sex: SEXES.find((sex) => sex === formData.get("sex")) ?? null,
    heightCm: read("heightCm", PROFILE_NUMBERS.heightCm),
    maxHr: read("maxHr", PROFILE_NUMBERS.maxHr),
  };
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
}

/** About three times what the formula by age is usually off. */
const ODD_BEATS = 30;

/** Every zone follows from the highest heart rate, so one wrong digit there would shift them all. */
export function profileDoubts({ birthYear, maxHr }: ProfileInput, today: string): string[] {
  if (birthYear === null || maxHr === null) return [];
  const usual = maxHrByAge(birthYear, today);
  if (Math.abs(maxHr - usual) <= ODD_BEATS) return [];
  return [`${PROFILE_NUMBERS.maxHr.label} ${maxHr} lệch nhiều so với mức thường gặp ở tuổi này (khoảng ${usual}).`];
}

export function parseWeight(formData: FormData): Parsed<number> {
  const value = readNumberVi(textOf(formData, "kg"), WEIGHT);
  return value === null ? { ok: false, errors: [`${WEIGHT.label} phải là số từ ${WEIGHT.min} đến ${WEIGHT.max} kg.`] } : { ok: true, value };
}

/** More than a meal, water and a hard match move the scale. */
const ODD_CHANGE = 0.05;
const ODD_WITHIN_DAYS = 28;

/** Asks about a weight far from the last one, such as two digits swapped. */
export function weightDoubts(kg: number, day: string, before: { day: string; kg: number } | undefined): string[] {
  if (!before || daysBetween(before.day, day) > ODD_WITHIN_DAYS) return [];
  const change = Math.abs(kg - before.kg);
  if (change <= before.kg * ODD_CHANGE) return [];
  return [`Lần cân ${formatDayMonth(before.day)} là ${formatWeight(before.kg)}, lệch ${formatWeight(change)}.`];
}

const KG = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

/** "72,4 kg" */
export const formatWeight = (kg: number) => `${KG.format(kg)} kg`;
