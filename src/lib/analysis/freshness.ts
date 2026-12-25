import "server-only";
import { and, gt, gte } from "drizzle-orm";
import { db, type Transaction } from "@/db";
import { activities, dailyCheckins, type Analysis } from "@/db/schema";
import { readState, writeState } from "@/lib/app-state";
import { addDays } from "@/lib/dates";
import type { AdviceLevel } from "@/lib/training/readiness";

/** When Claude last asked for the numbers. */
const READ_KEY = "analysis_read_at";
/** The same moment for the numbers behind the stored analysis. What came in later is not in it. */
const COVERS_KEY = "analysis_covers";
/** How hard the app advised to go at that last read, and at the one behind the stored analysis. */
const READ_LEVEL_KEY = "analysis_read_level";
const COVERS_LEVEL_KEY = "analysis_covers_level";
/** When recent numbers were last deleted, which leaves no row to find them by. */
const REMOVED_KEY = "numbers_removed_at";

/** A save under way during the read carries an earlier time than the moment it shows up. */
const OVERLAP_MS = 5_000;

/** Correcting a number from last week does not change what to do today. */
const firstDayThatCounts = (today: string) => addDays(today, -1);

/** Without anything to go on, the app has the owner train as planned. */
const levelOf = (advice: { level: AdviceLevel } | null): AdviceLevel => advice?.level ?? "full";

export async function noteNumbersRead(at: Date, advice: { level: AdviceLevel } | null): Promise<void> {
  await Promise.all([writeState(READ_KEY, new Date(at.getTime() - OVERLAP_MS).toISOString()), writeState(READ_LEVEL_KEY, levelOf(advice))]);
}

/** The analysis being saved was written from the numbers of the last read, not from those of now. */
export async function noteAnalysisSaved(tx: Transaction): Promise<void> {
  await writeState(COVERS_KEY, (await readState(READ_KEY, tx)) ?? new Date().toISOString(), tx);
  await writeState(COVERS_LEVEL_KEY, (await readState(READ_LEVEL_KEY, tx)) ?? levelOf(null), tx);
}

/** The level the stored analysis was written for, null when it is older than this was kept. */
export const coveredLevel = () => readState(COVERS_LEVEL_KEY);

/**
 * Whether today's analysis was written for another level than the app advises now, such as before the owner said they
 * are tired. Its weights would contradict the ones in the plan. A finished session has no advice left to contradict.
 */
export function contradicts(covered: string | null, advice: { level: AdviceLevel } | null): boolean {
  return covered !== null && advice !== null && covered !== advice.level;
}

export async function noteRemoval(tx: Transaction, day: string, today: string): Promise<void> {
  if (day >= firstDayThatCounts(today)) await writeState(REMOVED_KEY, new Date().toISOString(), tx);
}

/** Whether watch numbers, a match or a run changed since Claude read them for `analysis`, such as a nap in the afternoon. */
export async function hasNewNumbers(analysis: Analysis): Promise<boolean> {
  const from = firstDayThatCounts(analysis.day);
  const [covers, removed] = await Promise.all([readState(COVERS_KEY), readState(REMOVED_KEY)]);
  const since = covers === null ? analysis.updatedAt : new Date(covers);
  if (removed !== null && new Date(removed) > since) return true;

  const changed = await Promise.all([
    db().select({ day: dailyCheckins.day }).from(dailyCheckins).where(and(gte(dailyCheckins.day, from), gt(dailyCheckins.updatedAt, since))).limit(1),
    db().select({ day: activities.day }).from(activities).where(and(gte(activities.day, from), gt(activities.updatedAt, since))).limit(1),
  ]);
  return changed.some((rows) => rows.length > 0);
}
