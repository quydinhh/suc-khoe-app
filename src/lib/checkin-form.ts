import { z } from "zod";
import { isIsoDay } from "@/lib/dates";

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

const checkinFormSchema = z
  .object({
    day: z.string().refine(isIsoDay, "Ngày không hợp lệ."),
    sleepHours: optionalInt("Giờ ngủ", 0, 24),
    sleepMins: optionalInt("Phút ngủ", 0, 59),
    sleepScore: optionalInt("Điểm giấc ngủ", 0, 100),
    restingHr: optionalInt("Nhịp tim nghỉ", 25, 150),
    hrvMs: optionalInt("HRV", 1, 300),
    energy: optionalInt("Năng lượng", 1, 5),
    soreness: optionalInt("Độ mỏi cơ", 1, 5),
    note: z.string().trim().max(1000, "Ghi chú tối đa 1000 ký tự."),
  })
  .transform((form, ctx) => {
    const hasSleep = form.sleepHours !== null || form.sleepMins !== null;
    const sleepMinutes = hasSleep ? (form.sleepHours ?? 0) * 60 + (form.sleepMins ?? 0) : null;
    if (sleepMinutes !== null && sleepMinutes > 1440) {
      ctx.addIssue({ code: "custom", path: ["sleepHours"], message: "Thời gian ngủ không thể quá 24 giờ." });
      return z.NEVER;
    }
    return {
      day: form.day,
      sleepMinutes,
      sleepScore: form.sleepScore,
      restingHr: form.restingHr,
      hrvMs: form.hrvMs,
      energy: form.energy,
      soreness: form.soreness,
      note: form.note === "" ? null : form.note,
    };
  })
  .refine(
    (v) =>
      [v.sleepMinutes, v.sleepScore, v.restingHr, v.hrvMs, v.energy, v.soreness].some((x) => x !== null),
    "Hãy nhập ít nhất một chỉ số.",
  );

export type CheckinInput = z.output<typeof checkinFormSchema>;

export type CheckinParseResult =
  | { ok: true; value: CheckinInput }
  | { ok: false; errors: string[] };

const FIELDS = [
  "day",
  "sleepHours",
  "sleepMins",
  "sleepScore",
  "restingHr",
  "hrvMs",
  "energy",
  "soreness",
  "note",
] as const;

/** Validates the raw check-in form. Pure, so it is unit tested without a server. */
export function parseCheckinForm(formData: FormData): CheckinParseResult {
  const raw = Object.fromEntries(
    FIELDS.map((name) => {
      const value = formData.get(name);
      return [name, typeof value === "string" ? value : ""];
    }),
  );
  const result = checkinFormSchema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  return { ok: false, errors: [...new Set(result.error.issues.map((i) => i.message))] };
}
