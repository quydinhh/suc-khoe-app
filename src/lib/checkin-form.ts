import { z } from "zod";
import type { DailyCheckin } from "@/db/schema";
import { formatDurationVi, isRecordDay } from "@/lib/dates";

/** Allowed range per whole-number metric. The same limits guard the form, its parser and the screenshot reader. */
export const NUMBER_LIMITS = {
  readiness: { label: "Điểm sẵn sàng", min: 0, max: 100 },
  sleepScore: { label: "Điểm giấc ngủ", min: 0, max: 100 },
  restingHr: { label: "Nhịp tim nghỉ", min: 25, max: 150 },
  hrvMs: { label: "HRV", min: 1, max: 300 },
  awakenings: { label: "Số lần tỉnh giấc", min: 0, max: 99 },
  sleepHr: { label: "Nhịp tim khi ngủ", min: 25, max: 150 },
  spo2: { label: "SpO₂", min: 50, max: 100 },
  respRate: { label: "Nhịp thở", min: 4, max: 60 },
} as const;

/** Durations are typed as hours and minutes and stored as minutes. */
export const DURATIONS = {
  sleepMinutes: { label: "Thời gian ngủ", hours: "sleepHours", mins: "sleepMins" },
  deepMinutes: { label: "Ngủ sâu", hours: "deepHours", mins: "deepMins" },
  lightMinutes: { label: "Ngủ nhẹ", hours: "lightHours", mins: "lightMins" },
  remMinutes: { label: "Ngủ REM", hours: "remHours", mins: "remMins" },
  napMinutes: { label: "Ngủ ngắn", hours: "napHours", mins: "napMins" },
} as const;

export type NumberKey = keyof typeof NUMBER_LIMITS;
export type DurationKey = keyof typeof DURATIONS;
export type ClockKey = "bedTime" | "wakeTime";
type DurationField = (typeof DURATIONS)[DurationKey]["hours" | "mins"];

export type CheckinField = "day" | "note" | NumberKey | ClockKey | DurationField;
export type CheckinFormValues = Record<CheckinField, string>;

/** One number of the form as it is read, not typed. `field` is the input to correct it in. */
export type FilledMetric = { key: NumberKey | DurationKey | ClockKey; field: CheckinField; label: string; value: string };

const CLOCK_LABELS: Record<ClockKey, string> = { bedTime: "Giờ đi ngủ", wakeTime: "Giờ thức dậy" };

/** Everything that is filled in, in the order of the form. */
export function filledMetrics(values: CheckinFormValues): FilledMetric[] {
  const duration = (key: DurationKey): FilledMetric => {
    const { label, hours, mins } = DURATIONS[key];
    const isEmpty = values[hours] === "" && values[mins] === "";
    return { key, field: hours, label, value: isEmpty ? "" : formatDurationVi(Number(values[hours]) * 60 + Number(values[mins])) };
  };
  const number = (key: NumberKey): FilledMetric => ({ key, field: key, label: NUMBER_LIMITS[key].label, value: values[key] });
  const clock = (key: ClockKey): FilledMetric => ({ key, field: key, label: CLOCK_LABELS[key], value: values[key] });
  return [
    duration("sleepMinutes"),
    ...(["readiness", "sleepScore", "restingHr", "hrvMs"] as const).map(number),
    ...(["deepMinutes", "lightMinutes", "remMinutes", "napMinutes"] as const).map(duration),
    ...CLOCK_KEYS.map(clock),
    ...(["awakenings", "sleepHr", "spo2", "respRate"] as const).map(number),
  ].filter(({ value }) => value !== "");
}

const MAX_DAY_MINUTES = 1440;
const NUMBER_KEYS = Object.keys(NUMBER_LIMITS) as NumberKey[];
const DURATION_KEYS = Object.keys(DURATIONS) as DurationKey[];
const CLOCK_KEYS: readonly ClockKey[] = ["bedTime", "wakeTime"];
const DURATION_FIELDS = DURATION_KEYS.flatMap((key) => [DURATIONS[key].hours, DURATIONS[key].mins]);
const FIELDS: readonly CheckinField[] = ["day", "note", ...NUMBER_KEYS, ...CLOCK_KEYS, ...DURATION_FIELDS];

/** Empty input means "not measured"; anything else must be a whole number in range. */
function optionalInt(label: string, min: number, max: number) {
  return z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (value === "") return null;
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
        ctx.addIssue({ code: "custom", message: `${label} phải là số nguyên từ ${min} đến ${max}.` });
        return z.NEVER;
      }
      return parsed;
    });
}

const metric = (key: NumberKey) => optionalInt(NUMBER_LIMITS[key].label, NUMBER_LIMITS[key].min, NUMBER_LIMITS[key].max);
const hours = (key: DurationKey) => optionalInt(`${DURATIONS[key].label} (giờ)`, 0, 24);
const mins = (key: DurationKey) => optionalInt(`${DURATIONS[key].label} (phút)`, 0, 59);

const clock = (label: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(value), `${label} phải là giờ hợp lệ.`)
    .transform((value) => value || null);

const checkinFormSchema = z
  .object({
    day: z.string().refine(isRecordDay, "Ngày không hợp lệ."),
    readiness: metric("readiness"),
    sleepHours: hours("sleepMinutes"),
    sleepMins: mins("sleepMinutes"),
    sleepScore: metric("sleepScore"),
    restingHr: metric("restingHr"),
    hrvMs: metric("hrvMs"),
    deepHours: hours("deepMinutes"),
    deepMins: mins("deepMinutes"),
    lightHours: hours("lightMinutes"),
    lightMins: mins("lightMinutes"),
    remHours: hours("remMinutes"),
    remMins: mins("remMinutes"),
    napHours: hours("napMinutes"),
    napMins: mins("napMinutes"),
    bedTime: clock(CLOCK_LABELS.bedTime),
    wakeTime: clock(CLOCK_LABELS.wakeTime),
    awakenings: metric("awakenings"),
    sleepHr: metric("sleepHr"),
    spo2: metric("spo2"),
    respRate: metric("respRate"),
    note: z.string().trim().max(1000, "Ghi chú tối đa 1000 ký tự."),
    source: z.enum(["manual", "screenshot"]).catch("manual"),
  })
  .transform((form, ctx) => {
    const minutes = (key: DurationKey): number | null => {
      const h = form[DURATIONS[key].hours];
      const m = form[DURATIONS[key].mins];
      if (h === null && m === null) return null;
      const total = (h ?? 0) * 60 + (m ?? 0);
      if (total > MAX_DAY_MINUTES) {
        ctx.addIssue({ code: "custom", message: `${DURATIONS[key].label} không thể quá 24 giờ.` });
      }
      return total;
    };
    return {
      day: form.day,
      readiness: form.readiness,
      sleepMinutes: minutes("sleepMinutes"),
      sleepScore: form.sleepScore,
      restingHr: form.restingHr,
      hrvMs: form.hrvMs,
      deepMinutes: minutes("deepMinutes"),
      lightMinutes: minutes("lightMinutes"),
      remMinutes: minutes("remMinutes"),
      napMinutes: minutes("napMinutes"),
      bedTime: form.bedTime,
      wakeTime: form.wakeTime,
      awakenings: form.awakenings,
      sleepHr: form.sleepHr,
      spo2: form.spo2,
      respRate: form.respRate,
      note: form.note === "" ? null : form.note,
      source: form.source,
    };
  })
  .refine(
    (v) => [...NUMBER_KEYS, ...DURATION_KEYS, ...CLOCK_KEYS].some((key) => v[key] !== null),
    "Hãy nhập ít nhất một chỉ số.",
  );

export type CheckinInput = z.output<typeof checkinFormSchema>;

export type CheckinParseResult =
  | { ok: true; value: CheckinInput }
  | { ok: false; errors: string[] };

/** Validates the raw check-in form. Pure, so it is unit tested without a server. */
export function parseCheckinForm(formData: FormData): CheckinParseResult {
  const raw = Object.fromEntries(
    [...FIELDS, "source"].map((name) => {
      const value = formData.get(name);
      return [name, typeof value === "string" ? value : ""];
    }),
  );
  const result = checkinFormSchema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  return { ok: false, errors: [...new Set(result.error.issues.map((i) => i.message))] };
}

/** Minutes by which the numbers of one night may differ: the watch rounds, and leaves out the time awake. */
const NIGHT_TOLERANCE = 15;

const minuteOfDay = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/** Numbers that are possible on their own but do not fit together. Worth asking about, not wrong for certain. */
export function checkinDoubts({ sleepMinutes, deepMinutes, lightMinutes, remMinutes, napMinutes, bedTime, wakeTime }: CheckinInput): string[] {
  if (sleepMinutes === null) return [];
  const slept = formatDurationVi(sleepMinutes);
  // Some screens count the nap in, others do not.
  const nights = [sleepMinutes, sleepMinutes - (napMinutes ?? 0)];
  const doubts: string[] = [];
  if (deepMinutes !== null && lightMinutes !== null && remMinutes !== null) {
    const stages = deepMinutes + lightMinutes + remMinutes;
    if (nights.every((night) => Math.abs(night - stages) > NIGHT_TOLERANCE)) {
      doubts.push(`Ngủ sâu, nhẹ và REM cộng lại là ${formatDurationVi(stages)}, còn thời gian ngủ là ${slept}.`);
    }
  }
  if (bedTime !== null && wakeTime !== null) {
    const inBed = (minuteOfDay(wakeTime) - minuteOfDay(bedTime) + MAX_DAY_MINUTES) % MAX_DAY_MINUTES;
    if (nights.every((night) => night > inBed + NIGHT_TOLERANCE)) {
      doubts.push(`Từ ${bedTime} đến ${wakeTime} chỉ có ${formatDurationVi(inBed)}, còn thời gian ngủ là ${slept}.`);
    }
  }
  return doubts;
}

/** The metrics a watch reports, in the units they are stored in. */
export type WatchMetrics = { [K in NumberKey | DurationKey]: number } & {
  [K in ClockKey]: string;
};

/** Spreads metrics over the form's text fields. Missing metrics are left out, so the result can be merged. */
export function metricsToForm(metrics: { [K in keyof WatchMetrics]?: WatchMetrics[K] | null }): Partial<CheckinFormValues> {
  const form: Partial<CheckinFormValues> = {};
  for (const key of NUMBER_KEYS) {
    const value = metrics[key];
    if (value != null) form[key] = String(value);
  }
  for (const key of DURATION_KEYS) {
    const value = metrics[key];
    if (value == null) continue;
    form[DURATIONS[key].hours] = String(Math.floor(value / 60));
    form[DURATIONS[key].mins] = String(value % 60);
  }
  for (const key of CLOCK_KEYS) {
    // Postgres returns HH:MM:SS, time inputs want HH:MM.
    const value = metrics[key];
    if (value != null) form[key] = value.slice(0, 5);
  }
  return form;
}

/** Form values for a day: what is saved for it, or blanks. */
export function checkinFormValues(day: string, saved: DailyCheckin | undefined): CheckinFormValues {
  const blank = Object.fromEntries(FIELDS.map((name) => [name, ""])) as CheckinFormValues;
  return { ...blank, ...(saved ? metricsToForm(saved) : {}), day, note: saved?.note ?? "" };
}
