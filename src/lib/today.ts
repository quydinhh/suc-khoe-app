import "server-only";
import { addDays, dayInTimeZone, timeInTimeZone } from "@/lib/dates";
import { env } from "@/lib/env";

/** Today's calendar day in the app's time zone. Call only at request time. */
export function today(): string {
  return dayInTimeZone(new Date(), env().APP_TIMEZONE);
}

/** The current local day and "HH:MM" time in the app's time zone. Call only at request time. */
export function now(): { day: string; time: string } {
  const instant = new Date();
  return { day: dayInTimeZone(instant, env().APP_TIMEZONE), time: timeInTimeZone(instant, env().APP_TIMEZONE) };
}

/** The local time of an instant, as "HH:MM". */
export function clockTime(instant: Date): string {
  return timeInTimeZone(instant, env().APP_TIMEZONE);
}

/** An evening's training can run past midnight, until this time. */
const NIGHT_ENDS = "04:00";

/** Whether `day` is today, or yesterday while its night is not over. Call only at request time. */
export function isStillOn(day: string): boolean {
  const current = now();
  return day === current.day || (day === addDays(current.day, -1) && current.time < NIGHT_ENDS);
}
