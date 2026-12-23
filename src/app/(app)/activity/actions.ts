"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseActivityForm } from "@/lib/activity-form";
import { requireOwner } from "@/lib/dal";
import { today } from "@/lib/today";
import { getActivity, listActivities, markTrained, saveActivity } from "@/lib/training-log";
import { reviewWorkout, type Remark } from "@/lib/training/conditioning";

export type ActivityState = { errors: string[]; saved: { remarks: Remark[]; href: string } | null };

/**
 * Saves one match or run and ticks it off in the plan. A picture may be one of
 * several, so its form stays and shows what the coach makes of it; a form
 * filled in by hand is done and leads to the session's page.
 */
export async function saveActivityAction(_prev: ActivityState, formData: FormData): Promise<ActivityState> {
  await requireOwner();

  const parsed = parseActivityForm(formData);
  if (!parsed.ok) return { errors: parsed.errors, saved: null };
  const { day, session } = parsed.value;
  const now = today();
  if (day > now) return { errors: ["Không thể nhập cho ngày trong tương lai."], saved: null };

  await saveActivity(parsed.value);
  await markTrained(day, session, now);

  const href = `/workouts/${session}?day=${day}`;
  revalidatePath("/", "layout");
  if (parsed.value.source === "manual") redirect(href);

  const [workout, workouts] = await Promise.all([getActivity(day, session), listActivities(now)]);
  const others = workouts.filter((other) => other.day !== day || other.session !== session);
  return { errors: [], saved: { remarks: workout ? reviewWorkout(workout, others) : [], href } };
}
