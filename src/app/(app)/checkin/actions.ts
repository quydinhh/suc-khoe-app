"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { parseCheckinForm } from "@/lib/checkin-form";
import { saveRatings, upsertCheckin } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { today } from "@/lib/today";

export type CheckinFormState = { errors: string[] };

export async function saveCheckin(_prev: CheckinFormState, formData: FormData): Promise<CheckinFormState> {
  await requireOwner();

  const parsed = parseCheckinForm(formData);
  if (!parsed.ok) return { errors: parsed.errors };
  if (parsed.value.day > today()) return { errors: ["Không thể nhập cho ngày trong tương lai."] };

  await upsertCheckin(parsed.value);
  redirect("/");
}

const ratingSchema = z.object({ name: z.enum(["energy", "soreness"]), value: z.number().int().min(1).max(5) });

/** Saves one of today's ratings from a single tap on the today screen. */
export async function rateToday(name: "energy" | "soreness", value: number): Promise<{ ok: boolean }> {
  await requireOwner();
  const parsed = ratingSchema.safeParse({ name, value });
  if (!parsed.success) return { ok: false };
  await saveRatings(today(), { [parsed.data.name]: parsed.data.value });
  revalidatePath("/", "layout");
  return { ok: true };
}
