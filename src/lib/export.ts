import "server-only";
import { asc } from "drizzle-orm";
import { inTransaction } from "@/db";
import { activities, analyses, dailyCheckins, exerciseLogs, planDays, planSettings, reminderSettings } from "@/db/schema";
import { now } from "@/lib/today";

/**
 * Everything the owner has recorded, for a copy outside the app. The password
 * hash, the app's own keys and the notification addresses stay behind.
 */
export async function exportData() {
  const { day, time } = now();
  // One snapshot, so a save in the middle cannot leave the file half old and half new.
  const data = await inTransaction(
    async (tx) => ({
      checkins: await tx.select().from(dailyCheckins).orderBy(asc(dailyCheckins.day)),
      strength: await tx.select().from(exerciseLogs).orderBy(asc(exerciseLogs.day), asc(exerciseLogs.exercise)),
      activities: await tx.select().from(activities).orderBy(asc(activities.day), asc(activities.session)),
      plan: await tx.select().from(planDays).orderBy(asc(planDays.day)),
      analyses: await tx.select().from(analyses).orderBy(asc(analyses.day)),
      planSettings: await tx.select().from(planSettings),
      reminderSettings: await tx.select().from(reminderSettings),
    }),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  return { day, file: { app: "suc-khoe", version: 1, exportedAt: `${day} ${time}`, ...data } };
}
