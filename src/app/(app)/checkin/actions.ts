"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { z } from "zod";
import { checkinDoubts, parseCheckinForm } from "@/lib/checkin-form";
import { deleteCheckin, saveFeeling, upsertCheckin } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { isIsoDay } from "@/lib/dates";
import { isConfirmed } from "@/lib/doubts";
import { today } from "@/lib/today";
import { FEELINGS, type Feeling } from "@/lib/training/readiness";

export type CheckinFormState = { errors: string[]; doubts: string[] };

export async function saveCheckin(_prev: CheckinFormState, formData: FormData): Promise<CheckinFormState> {
  await requireOwner();

  const parsed = parseCheckinForm(formData);
  if (!parsed.ok) return { errors: parsed.errors, doubts: [] };
  if (parsed.value.day > today()) return { errors: ["Không thể nhập cho ngày trong tương lai."], doubts: [] };
  const doubts = checkinDoubts(parsed.value);
  if (!isConfirmed(formData, doubts)) return { errors: [], doubts };

  await upsertCheckin(parsed.value);
  // The pictures may also have held a match or a run. A step back does not open the saved form again.
  redirect(formData.get("next") === "activity" ? "/activity" : "/", RedirectType.replace);
}

/** Deletes everything entered for one morning. */
export async function deleteCheckinAction(formData: FormData): Promise<void> {
  await requireOwner();
  const day = formData.get("day");
  if (typeof day !== "string" || !isIsoDay(day)) return;
  await deleteCheckin(day, today());
  revalidatePath("/", "layout");
  redirect("/", RedirectType.replace);
}

/** Being ill or well again changes the plan as well, so that goes through `planAction`. */
const feelingSchema = z.enum(FEELINGS).extract(["tired", "pain"]).nullable();

/** Saves how the owner feels today from a single tap. `null` takes it back. */
export async function setFeeling(value: Feeling | null): Promise<{ ok: boolean }> {
  await requireOwner();
  const parsed = feelingSchema.safeParse(value);
  if (!parsed.success) return { ok: false };
  await saveFeeling(today(), parsed.data);
  revalidatePath("/", "layout");
  return { ok: true };
}
