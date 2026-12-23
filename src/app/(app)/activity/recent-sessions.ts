import "server-only";
import { addDays } from "@/lib/dates";
import { listPlanDays } from "@/lib/plan/week";
import type { SessionsByDay } from "./inbox-activities";

const DAYS = 60;

/** What was planned lately, to tell an indoor run that replaced a match from an easy one. */
export async function recentSessions(today: string): Promise<SessionsByDay> {
  const rows = await listPlanDays(addDays(today, -DAYS), today);
  return Object.fromEntries(rows.map((row) => [row.day, row.session]));
}
