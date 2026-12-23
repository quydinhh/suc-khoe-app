"use server";

import { redirect } from "next/navigation";
import { parseCheckinForm } from "@/lib/checkin-form";
import { upsertCheckin } from "@/lib/checkins";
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
