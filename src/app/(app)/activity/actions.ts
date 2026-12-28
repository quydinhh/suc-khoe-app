"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { activityDoubts, activityId, EDITED_FIELD, fillGaps, isSameActivity, isUnchanged, parseActivityForm, parseActivityId, replacementDoubt, retypeDoubt, type ActivityInput } from "@/lib/activity-form";
import { requireOwner } from "@/lib/dal";
import { isConfirmed } from "@/lib/doubts";
import { getHeart } from "@/lib/profile";
import { today } from "@/lib/today";
import { deleteActivity, getActivity, getTwin, listActivities, saveActivity } from "@/lib/training-log";
import { estimateEffort, ownEffort, reviewWorkout, type Remark } from "@/lib/training/conditioning";

export type ActivityState = { errors: string[]; doubts: string[]; saved: { remarks: Remark[]; href: string } | null };

/** Without the owner's own answer the watch's numbers say how hard it was. */
const withEffort = (activity: ActivityInput): ActivityInput => ({ ...activity, effort: activity.effort ?? estimateEffort(activity) });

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
  // A form opened from a saved activity already says which one it corrects.
  const [existing, twin] = await Promise.all([getActivity(day, session), edited ? undefined : getTwin(parsed.value)]);
  const movedFrom = edited && activityId(edited) !== activityId(parsed.value) ? edited : (twin ?? null);
  const isSaved = existing !== undefined && (isSameActivity(parsed.value, existing) || isUnchanged(withEffort(parsed.value), existing));
  const doubts = activityDoubts(parsed.value);
  if (existing && !isSaved && (movedFrom || !edited)) doubts.push(replacementDoubt(session, existing));
  if (twin) doubts.push(retypeDoubt(session, twin));
  if (!isConfirmed(formData, doubts)) return { errors: [], doubts, saved: null };

  const known = twin ?? (isSaved && !edited && parsed.value.source === "screenshot" ? existing : undefined);
  await saveActivity(withEffort(known ? fillGaps(parsed.value, { ...known, effort: ownEffort(known) }) : parsed.value), movedFrom, now);

  const href = `/workouts/${session}?day=${day}`;
  revalidatePath("/", "layout");
  if (parsed.value.source === "manual") redirect(href, RedirectType.replace);

  const [workout, workouts, heart] = await Promise.all([getActivity(day, session), listActivities(now), getHeart(now)]);
  const others = workouts.filter((other) => other.day !== day || other.session !== session);
  return { errors: [], doubts: [], saved: { remarks: workout ? reviewWorkout(workout, others, heart) : [], href } };
}

/** Deletes one match or run and opens the day it was on. */
export async function deleteActivityAction(formData: FormData): Promise<void> {
  await requireOwner();
  const activity = parseActivityId(formData.get(EDITED_FIELD));
  if (!activity) return;
  await deleteActivity(activity, today());
  revalidatePath("/", "layout");
  redirect(`/workouts/${activity.session}?day=${activity.day}`, RedirectType.replace);
}
