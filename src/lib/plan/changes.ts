import { addDays, formatDayShortVi } from "@/lib/dates";
import { legReserve } from "@/lib/training/readiness";
import type { PlanNote } from "./planner";
import { SESSION_LABEL, type Session } from "./sessions";

/** What the planner moves around. Matches only come and go when the owner says so. */
const PLANNED: readonly Session[] = ["strength_a", "strength_b", "match_sim", "zone2"];

/**
 * Plain-language list of what a re-plan moved, added or dropped, so the owner
 * sees the effect of calling a day off without comparing two calendars.
 * `chosen` is a day whose new session the owner has just been told.
 */
export function describeChanges(before: readonly Session[], after: readonly Session[], monday: string, chosen?: number): string[] {
  const label = (index: number) => formatDayShortVi(addDays(monday, index));
  const daysOf = (sessions: readonly Session[], target: Session) =>
    sessions.flatMap((session, index) => (session === target ? [index] : []));

  const changes: string[] = [];
  for (const session of PLANNED) {
    const was = daysOf(before, session);
    const now = daysOf(after, session);
    const removed = was.filter((day) => !now.includes(day));
    const added = now.filter((day) => !was.includes(day));
    const name = SESSION_LABEL[session];

    if (removed.length === 1 && added.length === 1) {
      changes.push(`${name} chuyển từ ${label(removed[0])} sang ${label(added[0])}.`);
      continue;
    }
    for (const day of added) if (day !== chosen) changes.push(`Thêm ${name} vào ${label(day)}.`);
    for (const day of removed) changes.push(`Bỏ ${name} của ${label(day)}, tuần này không còn chỗ phù hợp.`);
  }
  return changes;
}

/** A planner note as a sentence. `monday` turns day indexes into dates, `light` is the light week of a cycle. */
export function noteText(note: PlanNote, monday: string, light: boolean): string {
  switch (note.code) {
    case "missing_strength_a":
      return "Tuần này không xếp được Strength A.";
    case "missing_strength_b":
      return "Tuần này không xếp được Strength B.";
    case "missing_zone2":
      return "Tuần này không có buổi Zone 2.";
    case "no_rest_day":
      return "Tuần này chưa có ngày nghỉ hoàn toàn. Nên bỏ bớt một buổi nhẹ.";
    case "few_high_intensity":
      return `Tuần này chỉ có ${note.count} buổi cường độ cao, mục tiêu là 2.`;
    case "strength_before_match":
      return `${formatDayShortVi(addDays(monday, note.day))}: hôm sau có buổi nặng, tập chân dừng khi còn ${legReserve(light)} lần.`;
    case "back_to_back_high_intensity":
      return `${formatDayShortVi(addDays(monday, note.day))}: hai buổi cường độ cao liền nhau, ngủ đủ và giãn cơ kỹ.`;
  }
}
