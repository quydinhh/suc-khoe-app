"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { activityDoubts, activityId, EDITED_FIELD, fillGaps, isSameActivity, parseActivityForm, parseActivityId, replacementDoubt } from "@/lib/activity-form";
import { requireOwner } from "@/lib/dal";
import { isConfirmed } from "@/lib/doubts";
import { today } from "@/lib/today";
import { deleteActivity, getActivity, listActivities, markTrained, saveActivity, unmarkTrained } from "@/lib/training-log";
import { reviewWorkout, type Remark } from "@/lib/training/conditioning";

export type ActivityState = { errors: string[]; doubts: string[]; saved: { remarks: Remark[]; href: string } | null };

/**
 * Saves one match or run and ticks it off in the plan. A picture may be one of
 * several, so its form stays and shows what the coach makes of it; a form
 * filled in by hand is done and leads to the session's page.
 */
export async function saveActivityAction(_prev: ActivityState, formData: FormData): Promise<ActivityState> {
  await requireOwner();

  const parsed = parseActivityForm(formData);
  if (!parsed.ok) return { errors: parsed.errors, doubts: [], saved: null };
  const { day, session } = parsed.value;
  const now = today();
  if (day > now) return { errors: ["Không thể nhập cho ngày trong tương lai."], doubts: [], saved: null };

  const edited = parseActivityId(formData.get(EDITED_FIELD));
  const movedFrom = edited && activityId(edited) !== activityId(parsed.value) ? edited : null;
  const existing = await getActivity(day, session);
  const isSaved = existing !== undefined && isSameActivity(parsed.value, existing);
  const doubts = activityDoubts(parsed.value);
  if (existing && !isSaved && (movedFrom || !edited)) doubts.push(replacementDoubt(session, existing));
  if (!isConfirmed(formData, doubts)) return { errors: [], doubts, saved: null };

  await saveActivity(isSaved && !edited && parsed.value.source === "screenshot" ? fillGaps(parsed.value, existing) : parsed.value, movedFrom);
  if (movedFrom) await unmarkTrained(movedFrom.day, movedFrom.session, now);
  await markTrained(day, session, now);

  const href = `/workouts/${session}?day=${day}`;
  revalidatePath("/", "layout");
  if (parsed.value.source === "manual") redirect(href);

  const [workout, workouts] = await Promise.all([getActivity(day, session), listActivities(now)]);
  const others = workouts.filter((other) => other.day !== day || other.session !== session);
  return { errors: [], doubts: [], saved: { remarks: workout ? reviewWorkout(workout, others) : [], href } };
}

/** Deletes one match or run and opens the day it was on. */
export async function deleteActivityAction(formData: FormData): Promise<void> {
  await requireOwner();
  const activity = parseActivityId(formData.get(EDITED_FIELD));
  if (!activity) return;
  await deleteActivity(activity);
  await unmarkTrained(activity.day, activity.session, today());
  revalidatePath("/", "layout");
  redirect(`/workouts/${activity.session}?day=${activity.day}`);
}
