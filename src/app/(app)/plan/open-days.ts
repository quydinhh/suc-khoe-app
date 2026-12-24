import { isIsoDay } from "@/lib/dates";
import { createStoredState } from "@/lib/stored-state";

/** Day cards the owner opened or closed by hand. The others follow their default. */
type OpenDays = Record<string, boolean>;

/** About two months of days; older choices are forgotten. */
const KEPT_DAYS = 60;

function parseOpenDays(stored: unknown): OpenDays | null {
  if (typeof stored !== "object" || stored === null) return null;
  return Object.fromEntries(
    Object.entries(stored).filter(([day, open]) => isIsoDay(day) && typeof open === "boolean"),
  );
}

const state = createStoredState("open-days", parseOpenDays);

export const useOpenDays = state.use;

export function setDayOpen(day: string, open: boolean): void {
  const days = Object.entries({ ...state.get(), [day]: open }).sort(([a], [b]) => a.localeCompare(b));
  state.set(Object.fromEntries(days.slice(-KEPT_DAYS)));
}
