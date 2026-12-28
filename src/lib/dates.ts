const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Calendar day (YYYY-MM-DD) of `instant` in the given IANA time zone. */
export function dayInTimeZone(instant: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

/** Local time of `instant` as "HH:MM" in the given IANA time zone. */
export function timeInTimeZone(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(instant);
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDay(value: string): boolean {
  if (!ISO_DAY.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** No number of the owner's is older than this. An earlier day is a slip in the year. */
export const FIRST_RECORD_DAY = "2020-01-01";

/** True for a day that something can be recorded on. */
export function isRecordDay(value: string): boolean {
  return isIsoDay(value) && value >= FIRST_RECORD_DAY;
}

/** Adds (or subtracts) whole days to a YYYY-MM-DD day. */
export function addDays(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** Whole days from one YYYY-MM-DD day to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Monday first, like `weekdayIndex`. */
export const WEEKDAYS_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

/** "Thứ Tư, 23/12" style label for a YYYY-MM-DD day. */
export function formatDayVi(day: string): string {
  const label = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "UTC",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(`${day}T00:00:00Z`));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** 450 -> "7 giờ 30 phút". */
export function formatDurationVi(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} phút`;
  return minutes === 0 ? `${hours} giờ` : `${hours} giờ ${minutes} phút`;
}

/** 441 -> "7:21". */
export const formatClockLength = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

/** 0 for Monday … 6 for Sunday. */
export function weekdayIndex(day: string): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** The Monday of the week that `day` falls in. */
export function weekStart(day: string): string {
  return addDays(day, -weekdayIndex(day));
}

/** "Thứ Tư 23/12" style label without the comma, for use inside sentences. */
export function formatDayShortVi(day: string): string {
  return formatDayVi(day).replace(",", "");
}

/** "23/12" for a YYYY-MM-DD day. */
export function formatDayMonth(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}
