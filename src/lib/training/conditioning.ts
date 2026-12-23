import type { ActivityMetrics, CardioSession } from "@/lib/activity-form";
import type { AdviceLevel } from "./readiness";
import {
  DEFAULT_FAST,
  formatSpeed,
  isShortRun,
  PACES,
  PACE_TEXT,
  roundHalf,
  RUN_TITLE,
  speedsFor,
  stagesFor,
  timeline,
  totalSeconds,
  type RunKind,
} from "./run";

export type Workout = ActivityMetrics & { day: string; session: CardioSession; startTime: string | null; effort: number | null };

export type Remark = { tone: "good" | "watch"; text: string };

/** Share of the highest heart rate a match or a match-like run should reach. */
const MATCH_SHARE = 0.85;
/** Easy running stays in this band. */
export const EASY_BAND = [0.6, 0.75] as const;
/** Four-minute intervals aim for this band, as in Helgerud et al. 2001. */
export const INTERVAL_BAND = [0.9, 0.95] as const;
/** Where the heart rate should end up in a run that replaces a match. */
export const MATCH_BAND = [MATCH_SHARE, 0.95] as const;
export const PULSE_LABEL: Record<RunKind, string> = {
  bursts: "Nhịp tim cuối mỗi hiệp",
  long: "Nhịp tim từ phút thứ 2",
};
/** Minutes at or above the lactate threshold that make a run count as match-like. */
const MATCH_LIKE_MINUTES = 12;

/** The highest heart rate on record. Easy runs do not get near it, so they alone say nothing. */
export function peakHr(workouts: readonly Workout[]): number | null {
  const hard = workouts.filter((w) => w.session === "football" || (w.aerobicEffect ?? 0) >= 3.5 || (w.effort ?? 0) >= 9);
  const peaks = hard.flatMap((w) => w.maxHr ?? []);
  return peaks.length > 0 ? Math.max(...peaks) : null;
}

export function heartBand(peak: number, [low, high]: readonly [number, number]): [number, number] {
  return [Math.round(peak * low), Math.round(peak * high)];
}

/** Minutes at or above the lactate threshold, or null when the watch gave no zones. */
export function hardMinutes(w: Pick<ActivityMetrics, "zone3Minutes" | "zone4Minutes" | "zone5Minutes">): number | null {
  const zones = [w.zone3Minutes, w.zone4Minutes, w.zone5Minutes];
  return zones.every((zone) => zone === null) ? null : zones.reduce<number>((sum, zone) => sum + (zone ?? 0), 0);
}

/** Beats the heart slows down in the two minutes after stopping. */
export function pulseDrop(w: Pick<ActivityMetrics, "hrEnd" | "hrAfter">): number | null {
  return w.hrEnd !== null && w.hrAfter !== null ? w.hrEnd - w.hrAfter : null;
}

const percent = (value: number, of: number) => Math.round((value / of) * 100);

/** What a coach would say about one match or run. `others` are the owner's other workouts, newest first. */
export function reviewWorkout(w: Workout, others: readonly Workout[]): Remark[] {
  const remarks: Remark[] = [];
  const peak = peakHr([w, ...others]);
  const hard = hardMinutes(w);

  if (w.session === "football") {
    if (w.avgHr !== null && peak !== null && peak >= w.avgHr) {
      const share = percent(w.avgHr, peak);
      remarks.push(
        share >= 85
          ? { tone: "good", text: `Nhịp tim trung bình bằng ${share}% mức cao nhất của bạn. Đây là cường độ thi đấu thật, tính là buổi nặng nhất tuần.` }
          : { tone: "good", text: `Nhịp tim trung bình bằng ${share}% mức cao nhất của bạn, nhẹ hơn một trận căng (khoảng 85–90%).` },
      );
    }
    if (hard !== null && hard > 0) remarks.push({ tone: "good", text: `${hard} phút ở ngưỡng lactate trở lên.` });
  }

  if (w.session === "match_sim") remarks.push(...reviewSimulation(w, others, peak, hard));

  if (w.session === "zone2" && w.avgHr !== null && peak !== null) {
    const [low, high] = heartBand(peak, EASY_BAND);
    remarks.push(
      w.avgHr > high
        ? { tone: "watch", text: `Nhịp tim trung bình ${w.avgHr}, cao hơn vùng nhẹ ${low}–${high}. Lần sau chạy chậm lại hoặc xen đi bộ.` }
        : { tone: "good", text: `Nhịp tim trung bình ${w.avgHr}, đúng mức nhẹ để xây nền sức bền (tối đa ${high}).` },
    );
  }

  const drop = pulseDrop(w);
  const before = others.find((other) => other.session === w.session && other.day < w.day && pulseDrop(other) !== null);
  const dropBefore = before ? pulseDrop(before) : null;
  if (drop !== null && drop >= 0) {
    const trend =
      dropBefore === null ? "" : drop > dropBefore ? `, nhanh hơn lần trước (${dropBefore})` : drop < dropBefore ? `, lần trước là ${dropBefore}` : ", bằng lần trước";
    remarks.push({ tone: "good", text: `Sau 2 phút nghỉ, nhịp tim giảm ${drop} nhịp${trend}.` });
  }

  if ((w.recoveryHours ?? 0) >= 48) {
    remarks.push({ tone: "watch", text: `Đồng hồ báo cần ${w.recoveryHours} giờ để hồi phục hoàn toàn. Hôm sau chỉ nên nghỉ hoặc tập nhẹ.` });
  }
  return remarks;
}

function reviewSimulation(w: Workout, others: readonly Workout[], peak: number | null, hard: number | null): Remark[] {
  const match = others.find((other) => other.session === "football" && other.avgHr !== null);
  if (isMatchLike(w, peak, hard)) {
    return [{ tone: "good", text: hard ? `${hard} phút ở ngưỡng lactate trở lên, đủ nặng để thay một trận.` : "Cường độ đủ nặng để thay một trận." }];
  }
  if (w.avgHr === null || peak === null) return [];
  const compare = match?.avgHr ? `Trung bình ${w.avgHr}, còn trận gần nhất là ${match.avgHr}.` : `Trung bình ${w.avgHr}, bằng ${percent(w.avgHr, peak)}% mức cao nhất của bạn.`;
  return [{ tone: "watch", text: `Buổi này còn nhẹ so với trận thật. ${compare} Nó hợp với một buổi Zone 2 hơn.` }];
}

function isMatchLike(w: Workout, peak: number | null, hard: number | null): boolean {
  if (hard !== null) return hard >= MATCH_LIKE_MINUTES;
  return peak !== null && w.maxHr !== null && w.maxHr >= peak * MATCH_SHARE;
}

export type RunPlan = {
  title: string;
  text: string;
  /** Things to set on the treadmill or watch for. */
  targets: { label: string; value: string }[];
};

/** The next treadmill run in place of a match. */
export type Simulation = {
  kind: RunKind;
  /** Speed of a 30-second burst in km/h. Every other speed follows from it. */
  burst: number;
  /** Cut in half because of a poor morning. */
  short: boolean;
  reason: string;
  /** Heart rate to end up at, per kind of run. Null without a match or hard run to go by. */
  pulse: Record<RunKind, string> | null;
};

/** How much slower to run than on a good day, in km/h. */
const EASING: Record<AdviceLevel, number> = { full: 0, steady: 0.5, reduced: 1, recover: 1 };
const EASING_TEXT: Record<AdviceLevel, string> = {
  full: "",
  steady: " Hôm nay giảm 0,5 km/h vì cơ thể ở mức trung bình.",
  reduced: " Hôm nay cơ thể chưa sẵn sàng: rút ngắn bài và giảm 1 km/h.",
  recover: " Hôm nay nên nghỉ. Nếu vẫn chạy thì dùng bài ngắn này.",
};

/**
 * Alternates between short bursts and four-minute intervals once a run is as
 * hard on the heart as a match, and gets faster until then. `workouts` are
 * newest first, `level` is this morning's advice for a run today.
 */
export function planSimulation(workouts: readonly Workout[], level: AdviceLevel | null = null): Simulation {
  const peak = peakHr(workouts);
  const runs = workouts.filter((w) => w.session === "match_sim");
  const last = runs[0];
  const lastWasHard = last ? isMatchLike(last, peak, hardMinutes(last)) : false;
  const strained = (last?.effort ?? 0) >= 10;
  const kind = lastWasHard && runs.length % 2 === 1 ? "long" : "bursts";

  // Four-minute intervals are slower, so the run before still counts.
  const best = Math.max(0, ...runs.slice(0, 2).map((w) => w.topSpeed ?? 0));
  const step = strained ? 0 : lastWasHard ? 0.5 : 1;
  const planned = best > 0 ? roundHalf(best + step) : DEFAULT_FAST;

  const reason =
    best === 0
      ? "Tốc độ khởi điểm. Gửi ảnh buổi chạy để app chỉnh theo sức bạn."
      : strained
        ? "Lần trước kiệt sức, nên giữ tốc độ cũ."
        : kind === "long"
          ? "Lần trước đã đủ nặng, lần này đổi sang quãng dài."
          : lastWasHard
            ? "Lần trước đã đủ nặng, chỉ tăng 0,5 km/h."
            : "Lần trước còn nhẹ so với trận thật, nên tăng 1 km/h.";

  return {
    kind,
    burst: planned - (level ? EASING[level] : 0),
    short: isShortRun(level),
    reason: reason + (level ? EASING_TEXT[level] : ""),
    pulse: peak === null ? null : { bursts: heartBand(peak, MATCH_BAND).join("–"), long: heartBand(peak, INTERVAL_BAND).join("–") },
  };
}

function simulationPlan({ kind, burst, short, reason, pulse }: Simulation): RunPlan {
  const speeds = speedsFor(kind, burst);
  const segments = timeline(stagesFor(kind, short));
  const used = PACES.filter((pace) => segments.some((segment) => segment.pace === pace));
  return {
    title: `${RUN_TITLE[kind]}, ${Math.round(totalSeconds(segments) / 60)} phút`,
    text: reason,
    targets: [
      ...used.map((pace) => ({ label: PACE_TEXT[pace].name, value: `${formatSpeed(speeds[pace])} km/h` })),
      ...(pulse ? [{ label: PULSE_LABEL[kind], value: pulse[kind] }] : []),
    ],
  };
}

/** The next easy session: only the heart rate to stay under matters. */
export function planEasy(workouts: readonly Workout[]): RunPlan | null {
  const peak = peakHr(workouts);
  if (peak === null) return null;
  const [low, high] = heartBand(peak, EASY_BAND);
  return {
    title: "30–45 phút nhẹ",
    text: `Mức này tính từ nhịp tim cao nhất đã ghi được của bạn (${peak}).`,
    targets: [{ label: "Giữ nhịp tim", value: `${low}–${high}` }],
  };
}

/** A match shows how high the heart can go, which sets the pace of every other run. */
export function planFromMatch(workouts: readonly Workout[]): RunPlan | null {
  const peak = peakHr(workouts);
  if (peak === null) return null;
  const band = (range: readonly [number, number]) => heartBand(peak, range).join("–");
  return {
    title: "Dùng nhịp tim của trận để tập",
    text: `Mức cao nhất đã ghi được của bạn là ${peak}. Các buổi chạy khác nên giữ nhịp tim theo mức đó.`,
    targets: [
      { label: "Zone 2, xây nền sức bền", value: band(EASY_BAND) },
      { label: "Chạy mô phỏng trận", value: band(MATCH_BAND) },
      { label: "4 × 4 phút, từ phút thứ 2", value: band(INTERVAL_BAND) },
    ],
  };
}

/** The numbers that belong to a session's next run or, for a match, to the runs around it. `workouts` are newest first. */
export function planFor(session: CardioSession, workouts: readonly Workout[], level: AdviceLevel | null = null): RunPlan | null {
  if (session === "football") return planFromMatch(workouts);
  return session === "match_sim" ? simulationPlan(planSimulation(workouts, level)) : planEasy(workouts);
}
