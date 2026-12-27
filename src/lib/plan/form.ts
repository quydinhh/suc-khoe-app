import { isIsoDay, weekdayIndex } from "@/lib/dates";
import { DAYS_IN_WEEK } from "./planner";
import { isCoachDayMode, isFreeSession, type CoachDayMode, type FreeSession } from "./sessions";

/** What the owner can tell the app about a day. */
export const DAY_FLAGS = ["football", "coach", "busy"] as const;
export type DayFlag = (typeof DAY_FLAGS)[number];

/** One change to the plan, as sent by a button on the week or today screen. */
export type PlanOp =
  | { kind: "flag"; day: string; flag: DayFlag; value: boolean }
  /** `session: null` hands the day back to the planner. */
  | { kind: "session"; day: string; session: FreeSession | null }
  /** Train on a day the plan leaves free; the planner picks the session. */
  | { kind: "train"; day: string }
  | { kind: "done"; day: string; value: boolean }
  /** Every day from `day` to `to` is off, such as for a trip. */
  | { kind: "days_off"; day: string; to: string }
  /** `day` and the days off right after it are open again. */
  | { kind: "days_on"; day: string }
  /** The owner is ill, or well again. Only ever about today. */
  | { kind: "ill"; day: string; value: boolean }
  | { kind: "coach_week"; monday: string; weekdays: number[] }
  /** Takes the change with this id back. */
  | { kind: "undo"; id: string };

export type PlanDefaults = {
  defaultFootballDays: number[];
  defaultCoachDays: number[];
  coachDayMode: CoachDayMode;
};

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const AUTO = "auto";
const INVALID = "Yêu cầu không hợp lệ. Tải lại trang rồi thử lại.";

/**
 * Values for a submit button named `op`. The day (or the week's Monday) travels
 * in a hidden field of the same form, so one form serves all buttons of a day.
 */
export const planOp = {
  flag: (flag: DayFlag, value: boolean) => `flag:${flag}:${value ? 1 : 0}`,
  session: (session: FreeSession | null) => `session:${session ?? AUTO}`,
  train: () => "train",
  done: (value: boolean) => `done:${value ? 1 : 0}`,
  daysOff: (to: string) => `days_off:${to}`,
  daysOn: () => "days_on",
  ill: (value: boolean) => `ill:${value ? 1 : 0}`,
  coachWeek: (weekdays: readonly number[]) => `coach_week:${weekdays.join(",")}`,
  undo: (id: string) => `undo:${id}`,
};

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function parseBit(value: string | undefined): boolean | null {
  if (value === "1") return true;
  if (value === "0") return false;
  return null;
}

/** Weekday numbers (0 = Monday), deduplicated and sorted, or null if any is out of range. */
function parseWeekdays(values: readonly string[]): number[] | null {
  const days = new Set<number>();
  for (const value of values) {
    if (!/^[0-6]$/.test(value)) return null;
    days.add(Number(value));
  }
  return [...days].sort((a, b) => a - b);
}

/** Reads the `op` button value plus the form's `day` or `monday` field. Pure. */
export function parsePlanOp(formData: FormData): Parsed<PlanOp> {
  const invalid: Parsed<PlanOp> = { ok: false, error: INVALID };
  const [kind, first, second, ...extra] = field(formData, "op").split(":");
  if (extra.length > 0) return invalid;

  if (kind === "coach_week") {
    const monday = field(formData, "monday");
    if (second !== undefined || !isIsoDay(monday) || weekdayIndex(monday) !== 0) return invalid;
    const weekdays = parseWeekdays(first ? first.split(",") : []);
    if (weekdays === null || weekdays.length > DAYS_IN_WEEK) return invalid;
    return { ok: true, value: { kind, monday, weekdays } };
  }

  if (kind === "undo") return second === undefined && /^[0-9a-f-]{36}$/.test(first ?? "") ? { ok: true, value: { kind, id: first } } : invalid;

  const day = field(formData, "day");
  if (!isIsoDay(day)) return invalid;

  if (kind === "flag") {
    const flag = DAY_FLAGS.find((candidate) => candidate === first);
    const value = parseBit(second);
    if (!flag || value === null) return invalid;
    return { ok: true, value: { kind, day, flag, value } };
  }
  if (kind === "session" && second === undefined) {
    if (first === AUTO) return { ok: true, value: { kind, day, session: null } };
    if (isFreeSession(first)) return { ok: true, value: { kind, day, session: first } };
    return invalid;
  }
  if (kind === "train" && first === undefined) return { ok: true, value: { kind, day } };
  if (kind === "days_off" && second === undefined) {
    return isIsoDay(first ?? "") && first > day ? { ok: true, value: { kind, day, to: first } } : invalid;
  }
  if (kind === "days_on" && first === undefined) return { ok: true, value: { kind, day } };
  if ((kind === "done" || kind === "ill") && second === undefined) {
    const value = parseBit(first);
    if (value === null) return invalid;
    return { ok: true, value: { kind, day, value } };
  }
  return invalid;
}

/** Reads the defaults form: `football` and `coach` checkboxes plus the coaching rule. Pure. */
export function parsePlanDefaults(formData: FormData): Parsed<PlanDefaults> {
  const strings = (name: string) => formData.getAll(name).filter((value) => typeof value === "string");
  const defaultFootballDays = parseWeekdays(strings("football"));
  const defaultCoachDays = parseWeekdays(strings("coach"));
  const coachDayMode = field(formData, "coachDayMode");
  if (defaultFootballDays === null || defaultCoachDays === null || !isCoachDayMode(coachDayMode)) {
    return { ok: false, error: INVALID };
  }
  return { ok: true, value: { defaultFootballDays, defaultCoachDays, coachDayMode } };
}
