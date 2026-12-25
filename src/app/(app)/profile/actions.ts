"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayShortVi, isIsoDay } from "@/lib/dates";
import { isConfirmed } from "@/lib/doubts";
import { deleteWeight, lastWeightBefore, saveProfile, saveWeight } from "@/lib/profile";
import { formatWeight, parseProfileForm, parseWeight, profileDoubts, weightDoubts } from "@/lib/profile-form";
import { today } from "@/lib/today";

/** `saved` tells what was saved, null after a mistake or a question. */
export type ProfileState = { errors: string[]; doubts: string[]; saved: string | null };

export async function saveProfileAction(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  await requireOwner();
  const day = today();
  const parsed = parseProfileForm(formData, day);
  if (!parsed.ok) return { errors: parsed.errors, doubts: [], saved: null };
  const doubts = profileDoubts(parsed.value, day);
  if (!isConfirmed(formData, doubts)) return { errors: [], doubts, saved: null };

  await saveProfile(parsed.value);
  revalidatePath("/", "layout");
  return { errors: [], doubts: [], saved: "Đã lưu hồ sơ." };
}

export async function saveWeightAction(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  await requireOwner();
  const parsed = parseWeight(formData);
  if (!parsed.ok) return { errors: parsed.errors, doubts: [], saved: null };
  // The day the form was opened on, so a weight sent again after midnight is not a second one.
  const now = today();
  const day = formData.get("day") === addDays(now, -1) ? addDays(now, -1) : now;
  const doubts = weightDoubts(parsed.value, day, await lastWeightBefore(day));
  if (!isConfirmed(formData, doubts)) return { errors: [], doubts, saved: null };

  await saveWeight(day, parsed.value);
  revalidatePath("/", "layout");
  return { errors: [], doubts: [], saved: `Đã lưu ${formatWeight(parsed.value)} cho ${day === now ? "hôm nay" : formatDayShortVi(day)}.` };
}

export async function deleteWeightAction(formData: FormData): Promise<void> {
  await requireOwner();
  const day = formData.get("day");
  if (typeof day !== "string" || !isIsoDay(day)) return;
  await deleteWeight(day);
  revalidatePath("/", "layout");
}
