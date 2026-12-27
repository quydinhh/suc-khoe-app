import { z } from "zod";
import { isIsoDay, isRecordDay } from "@/lib/dates";
import { sessionInText, type Session } from "@/lib/plan/sessions";

/** Sessions recorded by the watch rather than set by set. */
export const CARDIO_SESSIONS = ["football", "match_sim", "zone2"] as const satisfies readonly Session[];
export type CardioSession = (typeof CARDIO_SESSIONS)[number];

export function isCardioSession(value: unknown): value is CardioSession {
  return typeof value === "string" && (CARDIO_SESSIONS as readonly string[]).includes(value);
}

/** Allowed range, unit and decimals per number. The same table drives the form, its parser and the screenshot reader. */
export const ACTIVITY_FIELDS = {
  durationMinutes: { label: "Thời lượng", unit: "phút", min: 1, max: 600, decimals: 0 },
  distanceKm: { label: "Quãng đường", unit: "km", min: 0, max: 99, decimals: 2 },
  calories: { label: "Tổng calo", unit: "kcal", min: 0, max: 5000, decimals: 0 },
  activeCalories: { label: "Calo hoạt động", unit: "kcal", min: 0, max: 5000, decimals: 0 },
  avgHr: { label: "Nhịp tim trung bình", unit: "bpm", min: 40, max: 230, decimals: 0 },
  maxHr: { label: "Nhịp tim cao nhất", unit: "bpm", min: 40, max: 230, decimals: 0 },
  aerobicEffect: { label: "Căng thẳng ưa khí", unit: "0–5", min: 0, max: 5, decimals: 1 },
  anaerobicEffect: { label: "Căng thẳng kỵ khí", unit: "0–5", min: 0, max: 5, decimals: 1 },
  recoveryHours: { label: "Thời gian phục hồi", unit: "giờ", min: 0, max: 200, decimals: 0 },
  zone5Minutes: { label: "Kỵ khí nâng cao", unit: "phút", min: 0, max: 600, decimals: 0 },
  zone4Minutes: { label: "Kỵ khí cơ bản", unit: "phút", min: 0, max: 600, decimals: 0 },
  zone3Minutes: { label: "Ngưỡng lactate", unit: "phút", min: 0, max: 600, decimals: 0 },
  zone2Minutes: { label: "Ưa khí nâng cao", unit: "phút", min: 0, max: 600, decimals: 0 },
  zone1Minutes: { label: "Ưa khí cơ bản", unit: "phút", min: 0, max: 600, decimals: 0 },
  hrEnd: { label: "Nhịp tim lúc dừng", unit: "bpm", min: 40, max: 230, decimals: 0 },
  hrAfter: { label: "Nhịp tim sau 2 phút", unit: "bpm", min: 40, max: 230, decimals: 0 },
  topSpeed: { label: "Tốc độ nhanh nhất", unit: "km/h", min: 1, max: 45, decimals: 1 },
} as const;

export type ActivityKey = keyof typeof ACTIVITY_FIELDS;
export const ACTIVITY_KEYS = Object.keys(ACTIVITY_FIELDS) as ActivityKey[];
export type ActivityMetrics = Record<ActivityKey, number | null>;

/** How hard the session was, on the 1–10 RPE scale. */
export const EFFORTS = [
  { value: 3, label: "Nhẹ" },
  { value: 5, label: "Vừa" },
  { value: 7, label: "Nặng" },
  { value: 9, label: "Rất nặng" },
  { value: 10, label: "Kiệt sức" },
] as const;

export type ActivityFormValues = Record<ActivityKey | "day" | "session" | "startTime" | "effort", string>;

export type ActivityInput = ActivityMetrics & {
  day: string;
  session: CardioSession;
  startTime: string | null;
  effort: number | null;
  source: "manual" | "screenshot";
};

const ZONE_KEYS = ["zone1Minutes", "zone2Minutes", "zone3Minutes", "zone4Minutes", "zone5Minutes"] as const;

/** Minutes per heart rate zone under the watch's own names. By number they mislead: an easy "zone2" run is spent in the watch's lowest zone. */
export function namedZones(metrics: Pick<ActivityMetrics, (typeof ZONE_KEYS)[number]>): Record<string, number> {
  return Object.fromEntries(ZONE_KEYS.flatMap((key) => (metrics[key] === null ? [] : [[ACTIVITY_FIELDS[key].label, metrics[key]]])));
}

export function limitsAllow(key: ActivityKey, value: number): boolean {
  const { min, max } = ACTIVITY_FIELDS[key];
  return value >= min && value <= max;
}

const DISPLAY = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

/** "1.240" for reading; inputs use `formatNumberVi`. */
export function displayNumber(value: number): string {
  return DISPLAY.format(value);
}

/** "6,45" for 6.45. */
export function formatNumberVi(value: number): string {
  return String(value).replace(".", ",");
}

/** "1.240" or "1,240". Only whole numbers can be written this way: 6,450 km is a distance. */
const GROUPED = /^\d{1,3}(?:[.,]\d{3})+$/;

export type NumberRange = { min: number; max: number; decimals: number };

/** A typed number with a decimal comma or point, or null when it is none or outside the range. */
export function readNumberVi(value: string, { min, max, decimals }: NumberRange): number | null {
  const whole = decimals === 0;
  const parsed = Number(whole && GROUPED.test(value) ? value.replace(/[.,]/g, "") : value.replace(",", "."));
  if (value === "" || !Number.isFinite(parsed) || parsed < min || parsed > max || (whole && !Number.isInteger(parsed))) return null;
  return Number(parsed.toFixed(decimals));
}

/** The numbers in a form as far as they can be read. */
export function readMetrics(values: Record<ActivityKey, string>): ActivityMetrics {
  return Object.fromEntries(ACTIVITY_KEYS.map((key) => [key, readNumberVi(values[key].trim(), ACTIVITY_FIELDS[key])])) as ActivityMetrics;
}

/** Empty means "not measured". */
function optionalNumber(key: ActivityKey) {
  const field = ACTIVITY_FIELDS[key];
  return z
    .string()
    .trim()
    .default("")
    .transform((value, ctx) => {
      if (value === "") return null;
      const read = readNumberVi(value, field);
      if (read === null) {
        ctx.addIssue({ code: "custom", message: `${field.label} phải là số ${field.decimals === 0 ? "nguyên " : ""}từ ${field.min} đến ${field.max}.` });
        return z.NEVER;
      }
      return read;
    });
}

const activityFormSchema = z
  .object({
    day: z.string().refine(isRecordDay, "Ngày không hợp lệ."),
    session: z.enum(CARDIO_SESSIONS, "Chọn loại buổi tập."),
    startTime: z
      .string()
      .trim()
      .default("")
      .refine((value) => value === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(value), "Giờ bắt đầu không hợp lệ.")
      .transform((value) => value || null),
    effort: z
      .string()
      .default("")
      .transform((value) => EFFORTS.find((effort) => String(effort.value) === value)?.value ?? null),
    source: z.enum(["manual", "screenshot"]).catch("manual"),
    ...(Object.fromEntries(ACTIVITY_KEYS.map((key) => [key, optionalNumber(key)])) as Record<
      ActivityKey,
      ReturnType<typeof optionalNumber>
    >),
  })
  .refine((form) => ACTIVITY_KEYS.some((key) => form[key] !== null), "Nhập ít nhất một số của buổi tập.")
  .refine(
    (form) => form.avgHr === null || form.maxHr === null || form.maxHr >= form.avgHr,
    "Nhịp tim cao nhất không thể thấp hơn nhịp tim trung bình.",
  );

export function parseActivityForm(
  formData: FormData,
): { ok: true; value: ActivityInput } | { ok: false; errors: string[] } {
  const entries = Object.fromEntries([...formData].filter(([, value]) => typeof value === "string"));
  const parsed = activityFormSchema.safeParse(entries);
  if (!parsed.success) return { ok: false, errors: [...new Set(parsed.error.issues.map((issue) => issue.message))] };
  return { ok: true, value: parsed.data };
}

/** The watch rounds every zone to whole minutes. */
const ZONE_TOLERANCE = 5;
/** Average km/h that nobody keeps up on foot. Zone 2 may be a bike ride, where only the limit of the top speed field holds. */
const FASTEST_ON_FOOT = 20;
/** The distance on a treadmill is a guess from the arm swing, so an average may come out a little above the top speed. */
const SPEED_TOLERANCE = 1.1;
/** Kilocalories per minute beyond what a trained athlete burns. */
const MOST_CALORIES = 25;

/** Numbers that are possible on their own but do not fit together. Worth asking about, not wrong for certain. */
export function activityDoubts(activity: ActivityMetrics & Pick<ActivityInput, "session">): string[] {
  const { durationMinutes, distanceKm, topSpeed, calories, activeCalories, maxHr, hrEnd, hrAfter, zone1Minutes, zone2Minutes, zone3Minutes, zone4Minutes, zone5Minutes } = activity;
  const zones = [zone1Minutes, zone2Minutes, zone3Minutes, zone4Minutes, zone5Minutes].reduce<number>((sum, zone) => sum + (zone ?? 0), 0);
  const doubts: string[] = [];
  if (durationMinutes !== null && zones > durationMinutes + ZONE_TOLERANCE) {
    doubts.push(`Các vùng nhịp tim cộng lại là ${zones} phút, dài hơn cả buổi ${durationMinutes} phút.`);
  }
  if (calories !== null && activeCalories !== null && activeCalories > calories) {
    doubts.push(`Calo hoạt động ${displayNumber(activeCalories)} lớn hơn tổng calo ${displayNumber(calories)}.`);
  }
  if (durationMinutes && distanceKm !== null) {
    const average = distanceKm / (durationMinutes / 60);
    const covered = `${displayNumber(distanceKm)} km trong ${durationMinutes} phút là trung bình ${displayNumber(Math.round(average * 10) / 10)} km/h`;
    if (average > (activity.session === "zone2" ? ACTIVITY_FIELDS.topSpeed.max : FASTEST_ON_FOOT)) doubts.push(`${covered}, nhanh bất thường.`);
    else if (topSpeed !== null && average > topSpeed * SPEED_TOLERANCE) doubts.push(`${covered}, cao hơn tốc độ nhanh nhất ${displayNumber(topSpeed)} km/h.`);
  }
  if (durationMinutes && calories !== null && calories / durationMinutes > MOST_CALORIES) {
    doubts.push(`${displayNumber(calories)} kcal trong ${durationMinutes} phút là nhiều bất thường.`);
  }
  if (hrEnd !== null && maxHr !== null && hrEnd > maxHr) {
    doubts.push(`Nhịp tim lúc dừng ${hrEnd} cao hơn nhịp tim cao nhất ${maxHr}.`);
  }
  if (hrEnd !== null && hrAfter !== null && hrAfter > hrEnd) {
    doubts.push(`Nhịp tim sau 2 phút nghỉ ${hrAfter} cao hơn lúc dừng ${hrEnd}.`);
  }
  return doubts;
}

/** Names the saved activity a form corrects, so changing its day or kind moves it instead of adding a second one. */
export const EDITED_FIELD = "edited";
type ActivityId = Pick<ActivityInput, "day" | "session">;
export const activityId = ({ day, session }: ActivityId) => `${day} ${session}`;

export function parseActivityId(value: unknown): ActivityId | null {
  const [day, session, ...rest] = typeof value === "string" ? value.split(" ") : [];
  return day !== undefined && isIsoDay(day) && isCardioSession(session) && rest.length === 0 ? { day, session } : null;
}

type SavedActivity = Pick<ActivityInput, "startTime" | "durationMinutes">;

/** A day keeps one activity of each kind. The same start means the same one, for example its picture sent twice. */
export function isSameActivity(input: SavedActivity, saved: SavedActivity): boolean {
  return input.startTime !== null && input.startTime === (saved.startTime?.slice(0, 5) ?? null);
}

/** Exactly what is saved already, such as a form sent again because its answer got lost. */
export function isUnchanged(input: ActivityInput, saved: ActivityMetrics & Pick<ActivityInput, "startTime" | "effort">): boolean {
  return ACTIVITY_KEYS.every((key) => input[key] === saved[key]) && input.effort === saved.effort && input.startTime === (saved.startTime?.slice(0, 5) ?? null);
}

/** Asks before another match or run of the day would be lost. */
export function replacementDoubt(session: CardioSession, saved: SavedActivity): string {
  const details = [saved.durationMinutes === null ? null : `${saved.durationMinutes} phút`, saved.startTime === null ? null : `lúc ${saved.startTime.slice(0, 5)}`];
  return `Ngày này đã có buổi ${[sessionInText(session), ...details].filter(Boolean).join(" ")}. Lưu là thay buổi đó.`;
}

/** Asks before a saved activity changes its kind. */
export function retypeDoubt(session: CardioSession, saved: Pick<ActivityInput, "session" | "startTime">): string {
  return `Buổi lúc ${saved.startTime?.slice(0, 5)} đã lưu là ${sessionInText(saved.session)}. Lưu là đổi buổi đó thành ${sessionInText(session)}.`;
}

/** A second picture of an activity may show less of it. What was known stays. */
export function fillGaps(input: ActivityInput, saved: ActivityMetrics & Pick<ActivityInput, "effort">): ActivityInput {
  const metrics = Object.fromEntries(ACTIVITY_KEYS.map((key) => [key, input[key] ?? saved[key]])) as ActivityMetrics;
  return { ...input, ...metrics, effort: input.effort ?? saved.effort };
}

/** Input values for a form that starts out from a saved activity or a screenshot. */
export function activityFormValues(
  /** Without a session the owner has to say which one it was. */
  base: { day: string; session: CardioSession | ""; startTime?: string | null; effort?: number | null },
  metrics: Partial<ActivityMetrics>,
): ActivityFormValues {
  const numbers = Object.fromEntries(
    ACTIVITY_KEYS.map((key) => {
      const value = metrics[key];
      return [key, value === null || value === undefined ? "" : formatNumberVi(value)];
    }),
  ) as Record<ActivityKey, string>;
  return {
    ...numbers,
    day: base.day,
    session: base.session,
    startTime: base.startTime?.slice(0, 5) ?? "",
    effort: base.effort ? String(base.effort) : "",
  };
}
