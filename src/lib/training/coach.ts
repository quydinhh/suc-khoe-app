import { addDays, daysBetween, formatDayShortVi, formatDurationVi } from "@/lib/dates";
import { isHighIntensity, isStrength, SESSION_LABEL, sessionInText, type Session } from "@/lib/plan/sessions";
import { hardMinutes, hasHardZones, isTaxing, reviewWorkout, type Heart, type Workout } from "./conditioning";
import type { ExerciseId } from "./exercises";
import { GUIDES } from "./guides";
import { countsPerSide, LOADS } from "./loads";
import { tonnage, type SetLog } from "./progression";
import { isReplaced, recordedOn } from "./results";

/** `act` needs something from the owner, `watch` is a warning, `good` is progress. */
export type CoachNote = {
  tone: "act" | "watch" | "good";
  title: string;
  text: string;
  href?: string;
  /** Has to be read before training, so it stays above the session. */
  before?: true;
};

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
  heart: Heart;
  logs: readonly ExerciseSetLog[];
  /** Names of today's lifts that are due for more weight. */
  increases: readonly string[];
};

const HOUR_MS = 3_600_000;
/** Adults need at least this much sleep (Watson et al. 2015). */
const SLEEP_GOAL = 7 * 60;

/** Local wall-clock time as a number, only for comparing with others of its kind. */
const wallClock = (day: string, time: string) => Date.parse(`${day}T${time.slice(0, 5)}:00Z`);

/**
 * Leg strength is still down 72 hours after a match (Silva et al. 2018). The
 * first two days are the ones worth a warning; after that it is a few percent.
 */
const RECOVERY_HOURS = 48;
/** Strength work, matches and match-like runs, on the guides' scale from 0 to 3. */
const HARD_LOAD = 2;

/**
 * The last match or match-like session that ended so recently that the legs are
 * not back yet. `session` is the one coming up on `day`: its own numbers of that
 * day are not what the legs still feel, but another session of the day is.
 */
export function unrecovered(workouts: readonly Workout[], heart: Heart, day: string, time: string, session: Session): Workout | null {
  const workout = workouts.find((w) => (w.day < day || (w.day === day && w.session !== session)) && isTaxing(w, workouts.filter((other) => other !== w), heart));
  if (!workout) return null;
  const end = wallClock(workout.day, workout.startTime ?? "20:00") + (workout.durationMinutes ?? 60) * 60_000;
  return wallClock(day, time) - end < RECOVERY_HOURS * HOUR_MS ? workout : null;
}

/** Whether both of the last two days were hard, by what was ticked off or by what was recorded beside the plan. */
export function isStrained(day: string, days: readonly CoachDay[], logs: readonly Pick<ExerciseSetLog, "day">[], workouts: readonly Workout[], heart: Heart): boolean {
  return [-1, -2].every((offset) => {
    const date = addDays(day, offset);
    return (
      days.some((row) => row.day === date && row.done && !row.busy && GUIDES[row.session].load >= HARD_LOAD) ||
      logs.some((log) => log.day === date) ||
      workouts.some((w) => w.day === date && isTaxing(w, workouts.filter((other) => other !== w), heart))
    );
  });
}

/** Whether the plan has a match or match-like run for the day after `day`, which the legs have to be ready for. */
export function isHardTomorrow(day: string, days: readonly Pick<CoachDay, "day" | "session" | "busy">[]): boolean {
  return days.some((row) => row.day === addDays(day, 1) && !row.busy && isHighIntensity(row.session));
}

/** What a coach would bring up today, most important first. Pure. */
export function dailyNotes({ day, time, days, nights, workouts, heart, logs, increases }: CoachInput): CoachNote[] {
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
        ? "Cần số kí và số lần để tính mức tạ buổi sau."
        : "Cần nhịp tim để tính buổi sau.",
      href: `/workouts/${row.session}?day=${row.day}`,
    });
  }

  // Before lifting the advice says what the legs can take, next to the other lifts.
  const hard = trainsToday && isHighIntensity(today.session) ? unrecovered(workouts, heart, day, time, today.session) : null;
  if (hard && today) {
    notes.push({
      tone: "watch",
      title: `Chân chưa hồi hết sau ${hard.session === "zone2" ? "buổi nặng" : sessionInText(hard.session)} ${hard.day === day ? "hôm nay" : formatDayShortVi(hard.day)}`,
      text: "Chân còn nặng thì đổi sang Zone 2 hoặc nghỉ.",
      before: true,
    });
  }

  const recent = nights.filter((night) => daysBetween(night.day, day) >= 0 && daysBetween(night.day, day) <= 2).flatMap((night) => night.sleepMinutes ?? []);
  const sleep = recent.length >= 2 ? Math.round(recent.reduce((sum, minutes) => sum + minutes, 0) / recent.length) : null;
  if (sleep !== null && sleep < SLEEP_GOAL) {
    notes.push({
      tone: "watch",
      title: "Bạn đang thiếu ngủ",
      text: `Trung bình ${recent.length} đêm gần đây là ${formatDurationVi(sleep)}, cần ít nhất 7 giờ. Tối nay ngủ sớm hơn ${formatDurationVi(Math.min(90, Math.ceil((SLEEP_GOAL - sleep) / 15) * 15))}.`,
    });
  }

  if (trainsToday && isStrength(today.session) && increases.length > 0) {
    notes.push({
      tone: "good",
      title: increases.length === 1 ? "Hôm nay tăng một bài" : `Hôm nay tăng ${increases.length} bài`,
      text: `${increases.join(", ")}. Đã điền sẵn.`,
      href: `/workouts/${today.session}?day=${day}`,
    });
  }

  const latest = workouts[0];
  if (latest && daysBetween(latest.day, day) <= 2) {
    const remarks = reviewWorkout(latest, workouts.slice(1), heart);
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
  /** Recorded beside the plan, such as a match on a day meant for strength. */
  extra: number;
  /** Kilograms moved in strength work. */
  tonnage: number;
  /** Whether that leaves out a bar of unknown weight. */
  barLeftOut: boolean;
  /** Matches and runs, and how many of them have the numbers behind the two sums below. */
  workouts: { total: number; withZones: number; withCalories: number };
  /** Minutes at or above the lactate threshold in matches and runs. */
  hardMinutes: number;
  calories: number;
};

export function weekStats(days: readonly CoachDay[], logs: readonly ExerciseSetLog[], workouts: readonly Workout[]): WeekStats {
  const dates = new Set(days.map((row) => row.day));
  const training = days.filter((row) => row.session !== "rest");
  const lifted = logs.filter((log) => dates.has(log.day));
  const cardio = workouts.filter((w) => dates.has(w.day));
  // Ticked off, but no picture was sent.
  const unrecorded = training.filter((row) => row.done && isHighIntensity(row.session) && !cardio.some((w) => w.day === row.day && w.session === row.session));
  return {
    planned: training.length,
    done: training.filter((row) => row.done).length,
    extra: days.reduce((sum, row) => sum + recordedOn(row.day, logs, workouts).filter((session) => session !== row.session).length, 0),
    tonnage: Math.round(lifted.reduce((sum, log) => sum + tonnage(log.sets, LOADS[log.exercise]), 0)),
    barLeftOut: lifted.some((log) => countsPerSide(LOADS[log.exercise])),
    workouts: {
      total: cardio.length + unrecorded.length,
      withZones: cardio.filter(hasHardZones).length,
      withCalories: cardio.filter((w) => w.calories !== null).length,
    },
    hardMinutes: cardio.reduce((sum, w) => sum + (hardMinutes(w) ?? 0), 0),
    calories: cardio.reduce((sum, w) => sum + (w.calories ?? 0), 0),
  };
}

/** The week in a few sentences. `daysLeft` counts today when it is not over. Pure. */
export function weekVerdict(days: readonly CoachDay[], day: string, workouts: readonly Pick<Workout, "day" | "session">[] = []): CoachNote[] {
  const notes: CoachNote[] = [];
  const missed = days.filter((row) => row.day < day && row.session !== "rest" && !row.busy && !row.done && !isReplaced(row, workouts));
  if (missed.length > 0) {
    notes.push({
      tone: "act",
      title: `${missed.length} buổi chưa rõ có tập không`,
      text: `${missed.map((row) => `${SESSION_LABEL[row.session]} ${formatDayShortVi(row.day)}`).join(", ")}. Đánh dấu đã tập hoặc báo nghỉ.`,
      href: "/plan",
    });
  }

  const strength = days.filter((row) => row.done && isStrength(row.session)).length;
  const intense = days.filter((row) => row.done && isHighIntensity(row.session)).length;
  if (strength >= 2 && intense >= 2) {
    notes.push({ tone: "good", title: "Đủ cả sức mạnh lẫn sức bền", text: `${strength} buổi tạ, ${intense} buổi cường độ cao.` });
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
