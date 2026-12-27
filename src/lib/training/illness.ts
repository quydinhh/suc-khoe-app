import { addDays, daysBetween } from "@/lib/dates";
import type { Feeling } from "./readiness";

type Said = { day: string; feeling: Feeling | null };

export type Illness = {
  /** How long it lasts or lasted, the first day included. */
  days: number;
  /** Which day of being well again this is, from 1 on. Null while still ill. */
  back: number | null;
};

/**
 * One easy day for each day of illness: advice for young athletes is one or two
 * per day missed (Purcell 2007). The least and the most are conventions.
 */
const FEWEST_EASY_DAYS = 2;
const MOST_EASY_DAYS = 14;

export function easyDaysAfter({ days }: Pick<Illness, "days">): number {
  return Math.min(MOST_EASY_DAYS, Math.max(FEWEST_EASY_DAYS, days));
}

type Spell = { from: string; until: string | null };

const isEasyDay = (day: string, from: string, until: string) => daysBetween(until, day) < easyDaysAfter({ days: daysBetween(from, until) });

/**
 * Every illness, oldest first. It lasts until the owner says anything else, so
 * silent days still belong to it. One that comes back within the easy days
 * never was over.
 */
function spells(said: readonly Said[]): Spell[] {
  const found: Spell[] = [];
  for (const { day, feeling } of said.filter((row) => row.feeling !== null).sort((a, b) => a.day.localeCompare(b.day))) {
    const last = found.at(-1);
    const isOpen = last !== undefined && last.until === null;
    if (feeling === "sick" && !isOpen) {
      if (last?.until && isEasyDay(day, last.from, last.until)) last.until = null;
      else found.push({ from: day, until: null });
    } else if (feeling !== "sick" && isOpen) {
      last.until = day;
    }
  }
  return found;
}

/** The illness that still matters on `day`: a current one, or one whose easy days are not over yet. */
export function illnessOn(day: string, said: readonly Said[]): Illness | null {
  const spell = spells(said.filter((row) => row.day <= day)).at(-1);
  if (!spell) return null;
  if (spell.until === null) return { days: daysBetween(spell.from, day) + 1, back: null };
  const illness = { days: daysBetween(spell.from, spell.until), back: daysBetween(spell.until, day) + 1 };
  return isEasyDay(day, spell.from, spell.until) ? illness : null;
}

/** Every day on which training was held back after an illness. */
export function easyDays(said: readonly Said[]): string[] {
  return spells(said).flatMap(({ from, until }) =>
    until === null ? [] : Array.from({ length: easyDaysAfter({ days: daysBetween(from, until) }) }, (_, index) => addDays(until, index)),
  );
}
