import { formatDayShortVi, formatDurationVi } from "@/lib/dates";
import { isHighIntensity, isStrength, SESSION_LABEL, sessionInText, type Session } from "@/lib/plan/sessions";
import { hardMinutes, reviewWorkout, type Workout } from "./conditioning";
import type { ExerciseId } from "./exercises";
import { GUIDES } from "./guides";
import { daysBetween, tonnage, type SetLog } from "./progression";

/** `act` needs something from the owner, `watch` is a warning, `good` is progress. */
export type CoachNote = { tone: "act" | "watch" | "good"; title: string; text: string; href?: string };

export type CoachDay = { day: string; session: Session; busy: boolean; done: boolean };
export type ExerciseSetLog = SetLog & { exercise: ExerciseId; session: Session };

export type CoachInput = {
  day: string;
  /** "14:05", local time. */
  time: string;
  /** Planned days around today, any order. */
  days: readonly CoachDay[];
  /** Nights by the morning they ended on. */
  nights: readonly { day: string; sleepMinutes: number | null }[];
  /** Newest first. */
  workouts: readonly Workout[];
  logs: readonly ExerciseSetLog[];
  /** Names of today's lifts that are due for more weight. */
  increases: readonly string[];
};

const HOUR_MS = 3_600_000;
/** Adults need at least this much sleep (American Academy of Sleep Medicine). */
const SLEEP_GOAL = 7 * 60;

/** Local wall-clock time as a number, only for comparing with others of its kind. */
const wallClock = (day: string, time: string) => Date.parse(`${day}T${time.slice(0, 5)}:00Z`);

/** Hours until the watch considers the last match or run recovered from. */
export function recoveryLeft(workouts: readonly Workout[], day: string, time: string): { workout: Workout; hours: number } | null {
  const workout = workouts.find((w) => w.recoveryHours !== null);
  if (!workout || workout.recoveryHours === null) return null;
  const end = wallClock(workout.day, workout.startTime ?? "20:00") + (workout.durationMinutes ?? 60) * 60_000 + workout.recoveryHours * HOUR_MS;
  const hours = Math.ceil((end - wallClock(day, time)) / HOUR_MS);
  return hours > 0 ? { workout, hours } : null;
}

/** What a coach would bring up today, most important first. Pure. */
export function dailyNotes({ day, time, days, nights, workouts, logs, increases }: CoachInput): CoachNote[] {
  const notes: CoachNote[] = [];
  const today = days.find((row) => row.day === day);
  const trainsToday = today !== undefined && !today.busy && !today.done && today.session !== "rest";

  // Training that is marked as done but has no numbers yet.
  for (const row of days) {
    const age = daysBetween(row.day, day);
    if (age < 0 || age > 2 || !row.done || row.session === "rest") continue;
    const recorded = isStrength(row.session)
      ? logs.some((log) => log.day === row.day && log.session === row.session)
      : workouts.some((w) => w.day === row.day && w.session === row.session);
    if (recorded || row.session === "zone2") continue;
    const when = age === 0 ? "hôm nay" : age === 1 ? "hôm qua" : formatDayShortVi(row.day);
    notes.push({
      tone: "act",
      title: isStrength(row.session) ? `Ghi lại ${SESSION_LABEL[row.session]} ${when}` : `Gửi ảnh ${sessionInText(row.session)} ${when}`,
      text: isStrength(row.session)
        ? "Chưa có số kí và số lần, nên buổi sau app chưa biết tăng tạ thế nào."
        : "Có nhịp tim của buổi này app mới biết bạn cần nghỉ bao lâu và lần sau chạy nhanh cỡ nào.",
      href: `/workouts/${row.session}?day=${row.day}`,
    });
  }

  const recovery = recoveryLeft(workouts, day, time);
  if (recovery && trainsToday && GUIDES[today.session].load >= 2) {
    const after = `${sessionInText(recovery.workout.session)} ${formatDayShortVi(recovery.workout.day)}`;
    notes.push({
      tone: "watch",
      title: `Còn khoảng ${recovery.hours} giờ nữa mới hồi phục hết`,
      text: isStrength(today.session)
        ? `Đồng hồ tính từ buổi ${after}. Hôm nay bài chân dừng ở RPE 6–7, phần tay và ngực tập bình thường.`
        : `Đồng hồ tính từ buổi ${after}. Nếu chân còn nặng thì đổi hôm nay sang Zone 2 hoặc nghỉ.`,
    });
  }

  const recent = nights.filter((night) => daysBetween(night.day, day) >= 0 && daysBetween(night.day, day) <= 2).flatMap((night) => night.sleepMinutes ?? []);
  const sleep = recent.length >= 2 ? Math.round(recent.reduce((sum, minutes) => sum + minutes, 0) / recent.length) : null;
  if (sleep !== null && sleep < SLEEP_GOAL) {
    notes.push({
      tone: "watch",
      title: "Bạn đang thiếu ngủ",
      text: `${recent.length} đêm gần nhất trung bình ${formatDurationVi(sleep)}, trong khi người lớn cần ít nhất 7 giờ. Tối nay đi ngủ sớm hơn ${formatDurationVi(Math.min(90, Math.ceil((SLEEP_GOAL - sleep) / 15) * 15))}.`,
    });
  }

  if (trainsToday && isStrength(today.session) && increases.length > 0) {
    notes.push({
      tone: "good",
      title: increases.length === 1 ? "Hôm nay tăng một bài" : `Hôm nay tăng ${increases.length} bài`,
      text: `${increases.join(", ")}. Mức mới đã điền sẵn trong giáo án.`,
      href: `/workouts/${today.session}?day=${day}`,
    });
  }

  const latest = workouts[0];
  if (latest && daysBetween(latest.day, day) <= 2) {
    const remarks = reviewWorkout(latest, workouts.slice(1));
    const main = remarks.find((remark) => remark.tone === "watch") ?? remarks[0];
    if (main) {
      notes.push({
        tone: main.tone,
        title: `Nhận xét ${sessionInText(latest.session)} ${formatDayShortVi(latest.day)}`,
        text: main.text,
        href: `/workouts/${latest.session}?day=${latest.day}`,
      });
    }
  }

  const ORDER: Record<CoachNote["tone"], number> = { act: 0, watch: 1, good: 2 };
  return notes.sort((a, b) => ORDER[a.tone] - ORDER[b.tone]);
}

export type WeekStats = {
  planned: number;
  done: number;
  /** Kilograms moved in strength work. */
  tonnage: number;
  /** Minutes at or above the lactate threshold in matches and runs. */
  hardMinutes: number;
  calories: number;
};

export function weekStats(days: readonly CoachDay[], logs: readonly ExerciseSetLog[], workouts: readonly Workout[]): WeekStats {
  const dates = new Set(days.map((row) => row.day));
  const training = days.filter((row) => row.session !== "rest");
  const cardio = workouts.filter((w) => dates.has(w.day));
  return {
    planned: training.length,
    done: training.filter((row) => row.done).length,
    tonnage: Math.round(logs.filter((log) => dates.has(log.day)).reduce((sum, log) => sum + tonnage(log.sets), 0)),
    hardMinutes: cardio.reduce((sum, w) => sum + (hardMinutes(w) ?? 0), 0),
    calories: cardio.reduce((sum, w) => sum + (w.calories ?? 0), 0),
  };
}

/** The week in a few sentences. `daysLeft` counts today when it is not over. Pure. */
export function weekVerdict(days: readonly CoachDay[], day: string, current: WeekStats, previous: WeekStats | null): CoachNote[] {
  const notes: CoachNote[] = [];
  const missed = days.filter((row) => row.day < day && row.session !== "rest" && !row.busy && !row.done);
  if (missed.length > 0) {
    notes.push({
      tone: "act",
      title: `${missed.length} buổi chưa rõ có tập không`,
      text: `${missed.map((row) => `${SESSION_LABEL[row.session]} ${formatDayShortVi(row.day)}`).join(", ")}. Đánh dấu đã tập hoặc báo nghỉ để app xếp lại.`,
      href: "/plan",
    });
  }

  const strength = days.filter((row) => row.done && isStrength(row.session)).length;
  const intense = days.filter((row) => row.done && isHighIntensity(row.session)).length;
  if (strength >= 2 && intense >= 2) {
    notes.push({ tone: "good", title: "Đủ cả sức mạnh lẫn sức bền", text: "Tuần này bạn đã có hai buổi tạ và hai buổi cường độ cao, đúng mục tiêu." });
  }

  if (previous && previous.tonnage > 0 && current.tonnage > 0) {
    const change = Math.round((current.tonnage / previous.tonnage - 1) * 100);
    if (change >= 30) {
      notes.push({ tone: "watch", title: `Khối lượng tạ tăng ${change}%`, text: "Tăng nhanh như vậy dễ mỏi dồn. Tuần sau giữ nguyên mức này trước khi tăng tiếp." });
    } else if (change >= 1) {
      notes.push({ tone: "good", title: `Khối lượng tạ tăng ${change}%`, text: "Tăng đều như vậy là đúng nhịp." });
    }
  }

  const left = days.filter((row) => row.day >= day && row.session !== "rest" && !row.busy && !row.done);
  if (left.length > 0) {
    notes.push({
      tone: "good",
      title: `Còn ${left.length} buổi trong tuần`,
      text: `${left.map((row) => `${SESSION_LABEL[row.session]} ${formatDayShortVi(row.day)}`).join(", ")}.`,
      href: "/plan",
    });
  }
  return notes;
}
