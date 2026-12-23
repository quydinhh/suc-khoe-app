import "server-only";
import { dayInTimeZone, timeInTimeZone } from "@/lib/dates";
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
