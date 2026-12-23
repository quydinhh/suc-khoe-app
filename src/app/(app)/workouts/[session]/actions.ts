"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/dal";
import { isIsoDay } from "@/lib/dates";
import { today } from "@/lib/today";
import { markTrained, saveLog } from "@/lib/training-log";
import { EXERCISE_IDS, type ExerciseId } from "@/lib/training/exercises";
import { MAX_SETS } from "@/lib/training/progression";

const setsSchema = z.object({
  day: z.string().refine(isIsoDay),
  session: z.enum(["strength_a", "strength_b"]),
  exercise: z.string().refine((value): value is ExerciseId => (EXERCISE_IDS as readonly string[]).includes(value)),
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
export async function saveSets(input: SetsInput): Promise<{ ok: boolean }> {
  await requireOwner();
  const parsed = setsSchema.safeParse(input);
  const now = today();
  if (!parsed.success || parsed.data.day > now) return { ok: false };

  const { day, session, sets } = parsed.data;
  await saveLog(parsed.data);
  if (sets.some((set) => !set.warmup)) await markTrained(day, session, now);
  revalidatePath("/", "layout");
  return { ok: true };
}
