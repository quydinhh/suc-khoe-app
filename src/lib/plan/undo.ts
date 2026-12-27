import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import type { Transaction } from "@/db";
import { planDays } from "@/db/schema";
import { readState, writeState } from "@/lib/app-state";
import { weekStart } from "@/lib/dates";
import { prepareWeek } from "./week";

/** Only the last change can be taken back, so one place to keep it is enough. */
const UNDO_KEY = "plan_undo";

/** Everything a change can set on a day. */
const KEPT = {
  day: planDays.day,
  session: planDays.session,
  football: planDays.football,
  coach: planDays.coach,
  busy: planDays.busy,
  manual: planDays.manual,
  done: planDays.done,
};
type KeptDay = Awaited<ReturnType<typeof keptDays>>[number];
type Kept = { id: string; before: KeptDay[]; after: KeptDay[] };

const keptDays = (tx: Transaction, from: string, to?: string) =>
  tx
    .select(KEPT)
    .from(planDays)
    .where(and(gte(planDays.day, from), to === undefined ? undefined : lte(planDays.day, to)))
    .orderBy(asc(planDays.day));

const isSame = (a: readonly KeptDay[], b: readonly KeptDay[]) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Runs a change of the plan and keeps the days as they were. Planning again
 * without the change would not always give the same days back. `undo` is null
 * when nothing changed, as when a change is sent again because its answer got lost.
 */
export async function undoable<Result>(tx: Transaction, day: string, today: string, change: () => Promise<Result>): Promise<{ result: Result; undo: string | null }> {
  const from = weekStart(day);
  await prepareWeek(tx, from, today);
  const before = await keptDays(tx, from);
  const result = await change();
  const after = await keptDays(tx, from);
  if (isSame(before, after)) return { result, undo: null };

  const kept: Kept = { id: randomUUID(), before, after };
  await writeState(UNDO_KEY, JSON.stringify(kept), tx);
  return { result, undo: kept.id };
}

/** Puts a day back that was called off by the last change. False when something else changed since. */
export async function takeBackDayOff(tx: Transaction, day: string): Promise<boolean> {
  const stored = await readState(UNDO_KEY, tx);
  const kept = stored === null ? null : (JSON.parse(stored) as Kept);
  const isOff = (days: readonly KeptDay[] | undefined) => days?.find((row) => row.day === day)?.busy;
  return kept !== null && isOff(kept.before) === false && isOff(kept.after) === true && takeBack(tx, kept.id);
}

/** Puts the days back. False when another change came in between: training recorded since then must not be lost. */
export async function takeBack(tx: Transaction, id: string): Promise<boolean> {
  const stored = await readState(UNDO_KEY, tx);
  const kept = stored === null ? null : (JSON.parse(stored) as Kept);
  if (kept?.id !== id) return false;

  const now = await keptDays(tx, kept.before[0].day, kept.before[kept.before.length - 1].day);
  // Asked for again because the answer got lost.
  if (isSame(now, kept.before)) return true;
  if (!isSame(now, kept.after)) return false;
  for (const [index, { day, ...values }] of kept.before.entries()) {
    if (isSame([kept.before[index]], [kept.after[index]])) continue;
    await tx
      .update(planDays)
      .set({ ...values, updatedAt: sql`now()` })
      .where(eq(planDays.day, day));
  }
  return true;
}
