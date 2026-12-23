import type { PlanDay } from "@/db/schema";

/**
 * One day of the plan as the analysis sees it. `session` is what will happen.
 * The usual match day is left out on purpose: that mark stays on a day the
 * owner reports as busy, where it reads like a match that is still on.
 */
export function plannedDay({ day, session, done, manual, coach, busy }: PlanDay) {
  return { day, session, done, manual, coach, busy };
}
