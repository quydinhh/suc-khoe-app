"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/dal";
import { isIsoDay } from "@/lib/dates";
import { today } from "@/lib/today";
import { hasLifts, markTrained, saveLog, unmarkTrained } from "@/lib/training-log";
import { EXERCISE_IDS, type ExerciseId } from "@/lib/training/exercises";
import { countsPerSide, LOADS } from "@/lib/training/loads";
import { MAX_SETS } from "@/lib/training/progression";
import type { SaveResult } from "@/lib/training/set-queue";

const setsSchema = z.object({
  day: z.string().refine(isIsoDay),
  session: z.enum(["strength_a", "strength_b"]),
  exercise: z.string().refine((value): value is ExerciseId => (EXERCISE_IDS as readonly string[]).includes(value)),
  /** Whether `kg` is one side of the bar on the sender's page. */
  perSide: z.boolean().default(false),
  sets: z
    .array(
      z.object({
        kg: z.number().min(0).max(500).multipleOf(0.25).nullable(),
        amount: z.number().int().min(1).max(600),
        at: z.iso.datetime().nullable(),
        warmup: z.literal(true).optional(),
      }),
    )
    .max(MAX_SETS),
  rir: z.number().int().min(0).max(4).nullable(),
});

export type SetsInput = z.input<typeof setsSchema>;

/** Saves the finished sets of one exercise. Called after every set, so it takes all of them each time. */
export async function saveSets(input: SetsInput): Promise<SaveResult> {
  await requireOwner();
  const parsed = setsSchema.safeParse(input);
  const now = today();
  if (!parsed.success || parsed.data.day > now) return { ok: false, reason: "invalid" };

  const { day, session, exercise, perSide, sets, rir } = parsed.data;
  const load = LOADS[exercise];
  // A page left open since before the exercise changed would save the old meaning.
  if (perSide !== countsPerSide(load)) return { ok: false, reason: "outdated" };
  if (load.kind === "weight" && sets.some((set) => set.kg === null)) return { ok: false, reason: "invalid" };
  await saveLog({ day, session, exercise, sets, rir });
  if (sets.some((set) => !set.warmup)) await markTrained(day, session, now);
  else if (!(await hasLifts(day, session))) await unmarkTrained(day, session, now);
  revalidatePath("/", "layout");
  return { ok: true };
}
