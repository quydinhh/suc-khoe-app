import "server-only";
import { asc, sql } from "drizzle-orm";
import { inTransaction, type Transaction } from "@/db";
import { activities, analyses, dailyCheckins, exerciseLogs, planDays, planSettings, profile, reminderSettings, weighIns } from "@/db/schema";
import { CYCLE_ANCHOR_KEY, readState, writeState } from "@/lib/app-state";
import { now } from "@/lib/today";

const EXPORTED_KEY = "exported_on";

/** The day the owner last took a copy, or null when there is none yet. */
export function lastExportDay(): Promise<string | null> {
  return readState(EXPORTED_KEY);
}

export async function noteExport(day: string): Promise<void> {
  await writeState(EXPORTED_KEY, day);
}

/**
 * Everything the owner has recorded, for a copy outside the app. The password
 * hash, the app's own keys and the notification addresses stay behind.
 * scripts/restore.mjs reads this file back, so a new table belongs in both;
 * e2e/backup.test.mjs fails until it is.
 */
export async function exportData() {
  const { day, time } = now();
  // One snapshot, so a save in the middle cannot leave the file half old and half new.
  const data = await inTransaction(
    async (tx) => ({
      migration: await lastMigration(tx),
      checkins: await tx.select().from(dailyCheckins).orderBy(asc(dailyCheckins.day)),
      strength: await tx.select().from(exerciseLogs).orderBy(asc(exerciseLogs.day), asc(exerciseLogs.exercise)),
      activities: await tx.select().from(activities).orderBy(asc(activities.day), asc(activities.session)),
      plan: await tx.select().from(planDays).orderBy(asc(planDays.day)),
      analyses: await tx.select().from(analyses).orderBy(asc(analyses.day)),
      planSettings: await tx.select().from(planSettings),
      reminderSettings: await tx.select().from(reminderSettings),
      profile: await tx.select().from(profile),
      weighIns: await tx.select().from(weighIns).orderBy(asc(weighIns.day)),
      cycleStart: await readState(CYCLE_ANCHOR_KEY, tx),
    }),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  return { day, file: { app: "suc-khoe", version: 4, exportedAt: `${day} ${time}`, ...data } };
}

/** Says what the numbers meant when the file was made, so an old copy can be brought up to date. */
async function lastMigration(tx: Transaction): Promise<number> {
  const { rows } = await tx.execute<{ last: string }>(sql`select max(created_at) as last from drizzle.__drizzle_migrations`);
  return Number(rows[0].last);
}
