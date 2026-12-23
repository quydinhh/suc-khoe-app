import "server-only";
import { dayInTimeZone } from "@/lib/dates";
import { env } from "@/lib/env";

/** Today's calendar day in the app's time zone. Call only at request time. */
export function today(): string {
  return dayInTimeZone(new Date(), env().APP_TIMEZONE);
}
