"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Transaction } from "@/db";
import { getIllness, isIll, saveFeeling } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayShortVi, isIsoDay, weekdayIndex } from "@/lib/dates";
import { describeChanges } from "@/lib/plan/changes";
import { parsePlanDefaults, parsePlanOp, type PlanOp } from "@/lib/plan/form";
import { isFreeSession, SESSION_LABEL } from "@/lib/plan/sessions";
import { takeBack, takeBackDayOff, undoable } from "@/lib/plan/undo";
import {
  bringForward,
  changePlan,
  endDaysOff,
  isEditableDay,
  openAgain,
  planDayToChange,
  savePlanSettings,
  setCoachDays,
  suggestTraining,
  takeDaysOff,
  updateDay,
  type DayPatch,
  type Replan,
} from "@/lib/plan/week";
import { today } from "@/lib/today";
import { easyDaysAfter } from "@/lib/training/illness";

/** `message` says what was done, `changes` what the re-plan moved because of it, `undo` is the id to take it back with. */
export type PlanActionState = { message: string | null; changes: string[]; errors: string[]; undo: string | null };

const UNCHANGED = "Các buổi khác giữ nguyên.";

function fail(error: string): PlanActionState {
  return { message: null, changes: [], errors: [error], undo: null };
}

/** `chosen` is the day whose new session `message` already names. */
function done(message: string, { result: replan, undo }: { result: Replan | null; undo: string | null }, chosen?: string): PlanActionState {
  const changes = replan ? describeChanges(replan.before, replan.after, replan.monday, chosen === undefined ? undefined : weekdayIndex(chosen)) : [];
  return { message, changes: changes.length > 0 ? changes : [UNCHANGED], errors: [], undo };
}

/** The plan is shown on the today screen and the week screen, so refresh both. */
function refreshPlanViews() {
  revalidatePath("/", "layout");
}

/** An illness calls today off, and every further day until the owner is well again. */
async function applyIllness(tx: Transaction, value: boolean, now: string): Promise<PlanActionState> {
  const illness = await getIllness(now, tx);
  const saved = (message: string, change: string): PlanActionState => ({ message, changes: [change], errors: [], undo: null });
  if (value) {
    if (!isIll(illness)) {
      const plan = await planDayToChange(tx, now, now);
      // What was trained before it began stays.
      if (!plan?.done) await undoable(tx, now, now, () => updateDay(tx, now, { busy: true }, now));
      await saveFeeling(now, "sick", tx);
    }
    return saved("Đã báo ốm, hôm nay nghỉ.", "Tạm ngưng nhắc nhập số và nhắc tập.");
  }
  if (!isIll(illness)) return saved("Đã bỏ báo ốm.", UNCHANGED);

  const isMistake = !isIll(await getIllness(addDays(now, -1), tx));
  await saveFeeling(now, null, tx);
  if (!(isMistake && (await takeBackDayOff(tx, now)))) await updateDay(tx, now, await openAgain(tx, now), now);
  if (isMistake) return saved("Đã bỏ báo ốm.", "Lịch về như trước.");
  const over = (await getIllness(now, tx)) ?? illness;
  return saved("Mừng bạn khỏe lại.", `Tập nhẹ ${easyDaysAfter(over)} ngày rồi trở lại bình thường.`);
}

async function applyDayOp(tx: Transaction, op: Exclude<PlanOp, { kind: "coach_week" | "undo" | "ill" }>, now: string): Promise<PlanActionState> {
  if (!isEditableDay(op.day, now)) return fail("Chỉ sửa được tuần này và ba tuần tới.");
  const row = await planDayToChange(tx, op.day, now);
  if (!row) return fail("Không tìm thấy lịch của ngày này.");
  const label = formatDayShortVi(op.day);

  if (op.kind === "days_off") {
    if (!isEditableDay(op.to, now)) return fail("Chỉ sửa được tuần này và ba tuần tới.");
    const replan = await undoable(tx, op.day, now, () => takeDaysOff(tx, op.day, op.to, now));
    return { ...done(`Đã báo nghỉ từ ${label} tới hết ${formatDayShortVi(op.to)}.`, replan), changes: ["App tự xếp lại các buổi còn lại."] };
  }
  if (op.kind === "days_on") {
    if (op.day === now && isIll(await getIllness(now, tx))) await saveFeeling(now, null, tx);
    return done(`Đã bỏ báo nghỉ từ ${label}.`, await undoable(tx, op.day, now, () => endDaysOff(tx, op.day, now)));
  }
  // Opening today again says that the illness is over.
  if (op.kind === "flag" && op.flag === "busy" && !op.value && op.day === now && isIll(await getIllness(now, tx))) return applyIllness(tx, false, now);

  let patch: DayPatch;
  let message: string;

  if (op.kind === "flag" && op.flag === "busy") {
    patch = op.value ? { busy: true } : await openAgain(tx, op.day);
    message = op.value ? `Đã báo nghỉ ${label}.` : `Đã bỏ báo nghỉ ${label}.`;
  } else if (row.busy) {
    return fail(`${label} đang báo nghỉ. Bỏ báo nghỉ trước khi sửa ngày này.`);
  } else if (op.kind === "flag" && op.flag === "football") {
    // A match replaces whatever was picked by hand. A finished mark stays only if it still describes the day.
    patch = op.value
      ? { football: true, manual: false, session: "football" }
      : { football: false, manual: false, ...(row.session === "football" ? { done: false } : {}) };
    message = op.value ? `Đã thêm trận đá banh vào ${label}.` : `Đã bỏ trận đá banh của ${label}.`;
  } else if (op.kind === "flag") {
    patch = { coach: op.value };
    message = op.value ? `Đã đánh dấu ${label} là ngày làm coach.` : `Đã bỏ ngày làm coach ${label}.`;
  } else if (op.kind === "session") {
    if (row.football) return fail(`${label} có trận đá banh. Bỏ trận trước nếu muốn đổi buổi.`);
    patch = op.session ? { manual: true, session: op.session } : { manual: false };
    message = op.session ? `Đã đổi ${label} thành ${SESSION_LABEL[op.session]}.` : `${label} do app tự xếp lại.`;
  } else if (op.kind === "train") {
    // A session picked by hand means the same tap arrived twice.
    if (row.session !== "rest" && !row.manual) return fail(`${label} đã có ${SESSION_LABEL[row.session]}.`);
    const session = row.session === "rest" ? await suggestTraining(tx, op.day, now) : row.session;
    patch = { manual: true, session };
    message = `${label} tập ${SESSION_LABEL[session]}.`;
  } else {
    if (op.day > now) return fail("Chưa tới ngày này nên chưa đánh dấu đã tập được.");
    if (row.session === "rest") return fail("Ngày nghỉ không có buổi tập để đánh dấu.");
    patch = { done: op.value };
    message = op.value ? `Đã ghi nhận ${SESSION_LABEL[row.session]} của ${label}.` : `Đã bỏ đánh dấu đã tập của ${label}.`;
  }

  return done(message, await undoable(tx, op.day, now, () => updateDay(tx, op.day, patch, now)), patch.session ? op.day : undefined);
}

/** Every button on the week and today screens: one day's flags, session or finished mark, or a week's coaching days. */
export async function planAction(_prev: PlanActionState, formData: FormData): Promise<PlanActionState> {
  await requireOwner();

  const parsed = parsePlanOp(formData);
  if (!parsed.ok) return fail(parsed.error);
  const op = parsed.value;
  const now = today();

  let result: PlanActionState;
  if (op.kind === "coach_week") {
    if (!isEditableDay(op.monday, now)) return fail("Chỉ sửa được tuần này và ba tuần tới.");
    const replan = await changePlan((tx) => undoable(tx, op.monday, now, () => setCoachDays(tx, op.monday, op.weekdays, now)));
    result = done(op.weekdays.length > 0 ? "Đã cập nhật ngày làm coach của tuần." : "Tuần này không có ngày làm coach.", replan);
  } else if (op.kind === "undo") {
    const isBack = await changePlan((tx) => takeBack(tx, op.id));
    result = isBack ? { message: "Đã hoàn tác.", changes: ["Lịch về như trước khi đổi."], errors: [], undo: null } : fail("Lịch đã đổi thêm sau đó nên không hoàn tác được.");
  } else if (op.kind === "ill") {
    if (op.day !== now) return fail("Đã sang ngày mới. Tải lại trang rồi thử lại.");
    result = await changePlan((tx) => applyIllness(tx, op.value, now));
  } else {
    result = await changePlan((tx) => applyDayOp(tx, op, now));
  }

  if (result.errors.length === 0) refreshPlanViews();
  return result;
}

/** Trains a later day's session today, then opens it. Returns only when that is not possible. */
export async function trainEarly(_prev: { error: string | null }, formData: FormData): Promise<{ error: string | null }> {
  await requireOwner();
  const session = formData.get("session");
  const from = formData.get("from");
  const now = today();
  if (!isFreeSession(session) || session === "rest" || typeof from !== "string" || !isIsoDay(from) || from <= now || !isEditableDay(from, now)) {
    return { error: "Không đổi được buổi này. Tải lại trang rồi thử lại." };
  }
  const error = await changePlan(async (tx) => {
    const row = await planDayToChange(tx, now, now);
    if (row?.done) return `Hôm nay đã tập ${SESSION_LABEL[row.session]} rồi.`;
    if (row?.football) return "Hôm nay có trận đá banh. Bỏ trận trong Lịch tuần trước.";
    if (isIll(await getIllness(now, tx))) await saveFeeling(now, null, tx);
    await bringForward(tx, session, from, now);
    return null;
  });
  if (error) return { error };

  refreshPlanViews();
  redirect(`/workouts/${session}?day=${now}&from=${from}`);
}

export type PlanDefaultsState = { saved: boolean; errors: string[] };

/** Saves how a new week starts out and how coaching days are treated. */
export async function savePlanDefaults(_prev: PlanDefaultsState, formData: FormData): Promise<PlanDefaultsState> {
  await requireOwner();

  const parsed = parsePlanDefaults(formData);
  if (!parsed.ok) return { saved: false, errors: [parsed.error] };

  await savePlanSettings(parsed.value, today());
  refreshPlanViews();
  return { saved: true, errors: [] };
}
