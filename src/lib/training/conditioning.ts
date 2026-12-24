import type { ActivityMetrics, CardioSession } from "@/lib/activity-form";
import { CYCLE_WEEKS, isLightDay, type Cycle } from "./cycle";
import type { AdviceLevel } from "./readiness";
import {
  DEFAULT_FAST,
  formatSpeed,
  inclineFor,
  isShortRun,
  paceName,
  PACES,
  roundHalf,
  RUN_KINDS,
  RUN_TEXT,
  speedsFor,
  stagesFor,
  timeline,
  totalSeconds,
  type RunKind,
  type RunSize,
} from "./run";

export type Workout = ActivityMetrics & { day: string; session: CardioSession; startTime: string | null; effort: number | null };

export type Remark = { tone: "good" | "watch"; text: string };

/** Share of the highest heart rate a match-like run should reach. Futsal averages 85–90% (Spyrou et al. 2020). */
const MATCH_SHARE = 0.85;
/** Moderate intensity as the ACSM defines it (Garber et al. 2011). */
export const EASY_BAND = [0.64, 0.76] as const;
/** Four-minute intervals aim for this band, as in Helgerud et al. 2001. */
export const INTERVAL_BAND = [0.9, 0.95] as const;
/** Where the heart rate should end up in a run that replaces a match. */
export const MATCH_BAND = [MATCH_SHARE, 0.95] as const;
export const PULSE_LABEL: Record<RunKind, string> = {
  bursts: "Nhịp tim cuối mỗi hiệp",
  long: "Nhịp tim từ phút thứ 2",
  hill: "Nhịp tim cuối mỗi hiệp",
};
/** Minutes at or above the lactate threshold that make a run count as match-like. */
const MATCH_LIKE_MINUTES = 12;

/** Peaks of two hard sessions differ by a few beats. One that stands out further is more likely a slip of the watch. */
const PEAK_SPREAD = 8;

/**
 * The highest heart rate that a second hard session comes close to, because
 * every zone follows from it. Until there is one the lower peak counts. Easy
 * runs do not get near the limit, so they alone say nothing.
 */
export function peakHr(workouts: readonly Workout[]): number | null {
  const hard = workouts.filter((w) => w.session === "football" || (w.aerobicEffect ?? 0) >= 3.5 || (w.effort ?? 0) >= 9);
  const peaks = hard.flatMap((w) => w.maxHr ?? []).sort((a, b) => b - a);
  return peaks.find((peak, index) => index + 1 < peaks.length && peak - peaks[index + 1] <= PEAK_SPREAD) ?? peaks[1] ?? peaks[0] ?? null;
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
          ? { tone: "good", text: `Nhịp tim trung bình ${share}% mức cao nhất: đúng cường độ thi đấu.` }
          : { tone: "good", text: `Nhịp tim trung bình ${share}% mức cao nhất, nhẹ hơn một trận căng (85–90%).` },
      );
    }
    if (hard !== null && hard > 0) remarks.push({ tone: "good", text: `${hard} phút ở ngưỡng lactate trở lên.` });
  }

  if (w.session === "match_sim") remarks.push(...reviewSimulation(w, others, peak, hard));

  if (w.session === "zone2" && w.avgHr !== null && peak !== null) {
    const [low, high] = heartBand(peak, EASY_BAND);
    remarks.push(
      w.avgHr > high
        ? { tone: "watch", text: `Nhịp tim ${w.avgHr}, cao hơn vùng nhẹ ${low}–${high}. Lần sau chạy chậm lại.` }
        : w.avgHr < low
          ? { tone: "good", text: `Nhịp tim ${w.avgHr}, nhẹ hơn vùng ${low}–${high}. Lần sau có thể nhanh hơn một chút.` }
          : { tone: "good", text: `Nhịp tim ${w.avgHr}, đúng vùng nhẹ (tối đa ${high}).` },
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
  return remarks;
}

function reviewSimulation(w: Workout, others: readonly Workout[], peak: number | null, hard: number | null): Remark[] {
  const match = others.find((other) => other.session === "football" && other.avgHr !== null);
  if (isMatchLike(w, peak, hard)) {
    return [{ tone: "good", text: hard ? `${hard} phút ở ngưỡng lactate trở lên, đủ nặng để thay một trận.` : "Cường độ đủ nặng để thay một trận." }];
  }
  if (w.avgHr === null || peak === null) return [];
  const compare = match?.avgHr ? `Trung bình ${w.avgHr}, còn trận gần nhất là ${match.avgHr}.` : `Trung bình ${w.avgHr}, bằng ${percent(w.avgHr, peak)}% mức cao nhất của bạn.`;
  return [{ tone: "watch", text: `Còn nhẹ so với trận thật. ${compare}` }];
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
  size: RunSize;
  reason: string;
  /** Heart rate to end up at, per kind of run. Null without a match or hard run to go by. */
  pulse: Record<RunKind, string> | null;
};

/** The most a run may add to the speed in km/h. A watch works out treadmill speed from the arms and can be far off. */
const MAX_STEP = 1;
/** The same for the first run, above the speed the app starts from. */
const FIRST_STEP = 2;

/** Top speeds as far as they can be believed, newest first. `runs` are newest first too. */
function believableSpeeds(runs: readonly Workout[]): number[] {
  const speeds: number[] = [];
  for (const { topSpeed } of [...runs].reverse()) {
    if (topSpeed === null) continue;
    // The kinds of run differ in speed, so the fastest of the last few is what the owner can do.
    const limit = speeds.length > 0 ? Math.max(...speeds.slice(0, RUN_KINDS.length)) + MAX_STEP : DEFAULT_FAST + FIRST_STEP;
    speeds.unshift(Math.min(topSpeed, limit));
  }
  return speeds;
}

/** What each week of a cycle adds to the runs: rounds per half, and the minutes of an easy run. */
const WEEKLY = [
  { extra: 0, easy: 30 },
  { extra: 1, easy: 35 },
  { extra: 1, easy: 40 },
  { extra: 2, easy: 45 },
  { extra: 0, easy: 30 },
] as const satisfies { length: typeof CYCLE_WEEKS };

/**
 * Takes turns between the kinds of run once a run is as hard on the heart as a
 * match, and gets faster until then. Within a cycle every week adds rounds and
 * the last one is light. `workouts` are newest first, `level` is this
 * morning's advice for a run today: only a fresh one gets faster.
 */
export function planSimulation(workouts: readonly Workout[], cycle: Cycle, level: AdviceLevel | null = null): Simulation {
  const peak = peakHr(workouts);
  const runs = workouts.filter((w) => w.session === "match_sim" && !isLightDay(w.day, cycle));
  const last = runs[0];
  const lastWasHard = last ? isMatchLike(last, peak, hardMinutes(last)) : false;
  const strained = (last?.effort ?? 0) >= 10;
  const kind = lastWasHard ? RUN_KINDS[runs.length % RUN_KINDS.length] : "bursts";

  const speeds = believableSpeeds(runs);
  const best = Math.max(0, ...speeds.slice(0, RUN_KINDS.length));
  const tired = isShortRun(level);
  const step = strained || cycle.light || tired || level === "steady" ? 0 : lastWasHard ? 0.5 : MAX_STEP;
  const planned = best > 0 ? roundHalf(best + step) : DEFAULT_FAST;
  const burst = planned - (tired ? 1 : 0);
  return {
    kind,
    burst,
    size: { short: tired || cycle.light, extra: WEEKLY[cycle.week - 1].extra, incline: inclineFor(cycle.number, burst) },
    reason: reason(),
    pulse: peak === null ? null : pulsesFrom(peak),
  };

  function reason(): string {
    if (cycle.light) return "Tuần nhẹ: chạy nửa bài, giữ tốc độ cũ.";
    if (best === 0) return "Tốc độ khởi điểm. Gửi ảnh buổi chạy để app chỉnh theo sức bạn.";
    if (strained) return "Lần trước kiệt sức, nên giữ tốc độ cũ.";
    if (tired) return "Sáng nay còn mệt: chậm hơn lần trước 1 km/h.";
    if (level === "steady") return "Hôm nay giữ tốc độ lần trước.";
    if (last?.topSpeed && last.topSpeed > speeds[0]) return `Lần trước ghi ${formatSpeed(last.topSpeed)} km/h, cao bất thường nên chỉ tăng từng bước.`;
    if (kind === "long") return "Lần trước đã đủ nặng, lần này đổi sang quãng dài.";
    if (kind === "hill") return "Lần trước đã đủ nặng, lần này đổi sang chạy dốc.";
    return lastWasHard ? "Lần trước đã đủ nặng, chỉ tăng 0,5 km/h." : "Lần trước còn nhẹ so với trận thật, nên tăng 1 km/h.";
  }
}

function pulsesFrom(peak: number): Record<RunKind, string> {
  const match = heartBand(peak, MATCH_BAND).join("–");
  return { bursts: match, long: heartBand(peak, INTERVAL_BAND).join("–"), hill: match };
}

function simulationPlan({ kind, burst, size, reason, pulse }: Simulation): RunPlan {
  const speeds = speedsFor(kind, burst, size.incline);
  const segments = timeline(stagesFor(kind, size));
  const used = PACES.filter((pace) => segments.some((segment) => segment.pace === pace));
  return {
    title: `${RUN_TEXT[kind].title}, ${Math.round(totalSeconds(segments) / 60)} phút`,
    text: reason,
    targets: [
      ...used.map((pace) => ({ label: paceName(kind, pace), value: `${formatSpeed(speeds[pace])} km/h` })),
      ...(kind === "hill" ? [{ label: "Độ dốc", value: `${size.incline}%` }] : []),
      ...(pulse ? [{ label: PULSE_LABEL[kind], value: pulse[kind] }] : []),
    ],
  };
}

/** The next easy session: only its length and the heart rate to stay under matter. */
export function planEasy(workouts: readonly Workout[], cycle: Cycle): RunPlan {
  const peak = peakHr(workouts);
  const title = `${WEEKLY[cycle.week - 1].easy} phút nhẹ`;
  if (peak === null) return { title, text: "Vẫn nói chuyện thoải mái được là đúng sức.", targets: [] };
  const [low, high] = heartBand(peak, EASY_BAND);
  return {
    title,
    text: `Tính từ nhịp tim cao nhất của bạn (${peak}).`,
    targets: [{ label: "Giữ nhịp tim", value: `${low}–${high}` }],
  };
}

/** A match shows how high the heart can go, which sets the pace of every other run. */
export function planFromMatch(workouts: readonly Workout[]): RunPlan | null {
  const peak = peakHr(workouts);
  if (peak === null) return null;
  const band = (range: readonly [number, number]) => heartBand(peak, range).join("–");
  return {
    title: "Vùng nhịp tim của bạn",
    text: `Tính từ nhịp tim cao nhất của bạn (${peak}).`,
    targets: [
      { label: "Zone 2", value: band(EASY_BAND) },
      { label: "Chạy mô phỏng trận", value: band(MATCH_BAND) },
      { label: "4 × 4 phút, từ phút thứ 2", value: band(INTERVAL_BAND) },
    ],
  };
}

/** The numbers that belong to a session's next run or, for a match, to the runs around it. `workouts` are newest first. */
export function planFor(session: CardioSession, workouts: readonly Workout[], cycle: Cycle, level: AdviceLevel | null = null): RunPlan | null {
  if (session === "football") return planFromMatch(workouts);
  return session === "match_sim" ? simulationPlan(planSimulation(workouts, cycle, level)) : planEasy(workouts, cycle);
}
