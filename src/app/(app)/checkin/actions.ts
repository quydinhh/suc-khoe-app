"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { parseCheckinForm } from "@/lib/checkin-form";
import { saveFeeling, upsertCheckin } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { today } from "@/lib/today";
import { FEELINGS, type Feeling } from "@/lib/training/readiness";

export type CheckinFormState = { errors: string[] };

export async function saveCheckin(_prev: CheckinFormState, formData: FormData): Promise<CheckinFormState> {
  await requireOwner();

  const parsed = parseCheckinForm(formData);
  if (!parsed.ok) return { errors: parsed.errors };
  if (parsed.value.day > today()) return { errors: ["Không thể nhập cho ngày trong tương lai."] };

  await upsertCheckin(parsed.value);
  redirect("/");
}

const feelingSchema = z.enum(FEELINGS).nullable();

/** Saves how the owner feels today from a single tap. `null` takes it back. */
export async function setFeeling(value: Feeling | null): Promise<{ ok: boolean }> {
  await requireOwner();
  const parsed = feelingSchema.safeParse(value);
  if (!parsed.success) return { ok: false };
  await saveFeeling(today(), parsed.data);
  revalidatePath("/", "layout");
  return { ok: true };
}
