import type { ActivityMetrics, CardioSession } from "@/lib/activity-form";
import { formatNumberVi } from "@/lib/activity-form";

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

const roundHalf = (value: number) => Math.round(value * 2) / 2;

/**
 * The next treadmill run in place of a match. It alternates between short
 * bursts and four-minute intervals, and the bursts get faster until a run is
 * as hard on the heart as a match. `workouts` are newest first.
 */
export function planSimulation(workouts: readonly Workout[]): RunPlan {
  const peak = peakHr(workouts);
  const runs = workouts.filter((w) => w.session === "match_sim");
  const last = runs[0];
  const pulse = peak === null ? null : heartBand(peak, MATCH_BAND);

  const lastWasHard = last ? isMatchLike(last, peak, hardMinutes(last)) : false;
  if (last && lastWasHard && runs.length % 2 === 1) {
    const band = peak === null ? null : heartBand(peak, INTERVAL_BAND);
    return {
      title: "4 × 4 phút",
      text: "Lần trước biến tốc đã đủ nặng, lần này đổi sang quãng dài để nâng sức bền. Mỗi quãng 4 phút, đi bộ hoặc chạy chậm 3 phút giữa các quãng.",
      targets: [
        ...(band ? [{ label: "Nhịp tim từ phút thứ 2", value: `${band[0]}–${band[1]}` }] : []),
        { label: "Độ dốc", value: "1–3%" },
      ],
    };
  }

  const speed = last?.topSpeed ? roundHalf(last.topSpeed + (lastWasHard ? 0.5 : 1)) : null;
  const strained = (last?.effort ?? 0) >= 10;
  const text = !last
    ? "Chọn tốc độ mà cuối đoạn nhanh chỉ nói được vài từ. Chạy xong gửi ảnh, lần sau app chỉnh tốc độ cho bạn."
    : strained
      ? "Lần trước bạn đã kiệt sức, nên giữ tốc độ cũ và chạy cho đủ vòng."
      : lastWasHard
        ? "Lần trước đủ nặng. Tăng nhẹ tốc độ đoạn nhanh, hoặc giữ tốc độ và thêm một vòng mỗi hiệp."
        : "Lần trước còn nhẹ so với trận thật, nên đoạn nhanh cần nhanh hơn. Máy tăng tốc chậm thì nâng độ dốc lên 4–6%.";
  const fast = strained && last?.topSpeed ? roundHalf(last.topSpeed) : speed;
  return {
    title: "Biến tốc 2 hiệp × 6 vòng",
    text,
    targets: [
      ...(fast ? [{ label: "Đoạn nhanh 30 giây", value: `khoảng ${formatNumberVi(fast)} km/h` }] : []),
      ...(pulse ? [{ label: "Nhịp tim cuối mỗi hiệp", value: `${pulse[0]}–${pulse[1]}` }] : []),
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
export function planFor(session: CardioSession, workouts: readonly Workout[]): RunPlan | null {
  if (session === "football") return planFromMatch(workouts);
  return session === "match_sim" ? planSimulation(workouts) : planEasy(workouts);
}
