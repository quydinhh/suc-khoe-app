import type { Session } from "@/lib/plan/sessions";
import { GUIDES } from "./guides";

export type ReadinessBand = { min: number; label: string; tone: "good" | "fair" | "low" };

/** The bands Huawei Health uses for its physical readiness score. */
const BANDS: readonly ReadinessBand[] = [
  { min: 90, label: "Rất tốt", tone: "good" },
  { min: 80, label: "Tốt", tone: "good" },
  { min: 70, label: "Trung bình", tone: "fair" },
  { min: 60, label: "Thấp", tone: "low" },
  { min: 0, label: "Cần chú ý", tone: "low" },
];

export function readinessBand(score: number): ReadinessBand {
  return BANDS.find((band) => score >= band.min) ?? BANDS[BANDS.length - 1];
}

export type MorningState = { readiness: number | null; energy: number | null; soreness: number | null; sleepMinutes: number | null };

/** Performance drops measurably after a night this short (Craven et al. 2022). */
const SHORT_NIGHT = 6 * 60;

/** From training as planned down to leaving it for another day. */
const LEVELS = ["full", "steady", "reduced", "recover"] as const;
export type AdviceLevel = (typeof LEVELS)[number];

export type Advice = {
  level: AdviceLevel;
  title: string;
  text: string;
  /** Offer to turn today into an easy day. */
  offerEasy: boolean;
};

/**
 * No maker has published how its readiness score is worked out, let alone
 * validated it (Doherty et al. 2025), while how athletes say they feel tracks
 * training load better than objective measures do (Saw et al. 2016). So the
 * score sets the starting point and the owner's own rating moves it.
 */
function levelFor({ readiness, energy, soreness, sleepMinutes }: MorningState): AdviceLevel | null {
  const rated = energy !== null || soreness !== null;
  if (readiness === null && !rated) return null;

  let index = readiness === null || readiness >= 80 ? 0 : readiness >= 70 ? 1 : readiness >= 60 ? 2 : 3;
  const drained = energy === 1 || soreness === 5;
  const tired = energy === 2 || soreness === 4;
  const fresh = energy !== null && energy >= 4 && soreness !== null && soreness <= 2;
  if (drained) index = 3;
  else if (tired) index = Math.max(index + (readiness === null ? 0 : 1), 2);
  else if (fresh) index -= 1;
  // A poor score alone does not cancel a session the owner feels up to.
  else if (rated) index = Math.min(index, 2);
  if (sleepMinutes !== null && sleepMinutes <= SHORT_NIGHT) index = Math.max(index, 1);
  return LEVELS[Math.min(Math.max(index, 0), LEVELS.length - 1)];
}

const TITLE: Record<AdviceLevel, string> = {
  full: "Tập đủ như lịch",
  steady: "Tập như lịch, không tăng tạ",
  reduced: "Tập nhẹ hơn lịch",
  recover: "Ưu tiên hồi phục",
};

const STEADY_TITLE = { easy: TITLE.full, intense: "Tập như lịch, giữ sức một chút" };

const STRENGTH: Record<AdviceLevel, string> = {
  full: "Mỗi hiệp dừng khi còn làm thêm được 2–3 lần.",
  steady: "Giữ mức tạ lần trước, dừng khi còn 3 lần.",
  reduced: "Đã bớt một hiệp và 10% tạ mỗi bài. Bỏ phần bổ trợ.",
  recover: "Nên đổi hôm nay sang Zone 2 nhẹ.",
};

const FOOTBALL: Record<AdviceLevel, string> = {
  full: "Khởi động đủ rồi chơi hết sức.",
  steady: "Khởi động đủ, chia sức cho cả trận.",
  reduced: "Khởi động kỹ, xin ra nghỉ nhiều lượt.",
  recover: "Nên bỏ trận này, hoặc chỉ vào sân ít phút.",
};

const MATCH_SIM: Record<AdviceLevel, string> = {
  full: "Chạy đủ bài.",
  steady: "Đã giảm tốc độ 0,5 km/h.",
  reduced: "Đã rút bài còn một nửa và giảm 1 km/h.",
  recover: "Nên đổi hôm nay sang Zone 2 nhẹ hoặc nghỉ.",
};

const EASY: Record<AdviceLevel, string> = {
  full: "Giữ mức vẫn nói chuyện được.",
  steady: "Giữ mức vẫn nói chuyện được.",
  reduced: "Rút còn 20–30 phút.",
  recover: "Đi bộ 20 phút là đủ.",
};

/** What this morning's numbers mean for the planned session, or null when there is nothing to go on. */
export function trainingAdvice(session: Session, state: MorningState): Advice | null {
  const level = levelFor(state);
  if (level === null || session === "rest") return null;

  const tone = GUIDES[session].tone;
  const text =
    tone === "strength" ? STRENGTH[level] : session === "football" ? FOOTBALL[level] : session === "match_sim" ? MATCH_SIM[level] : EASY[level];
  // Only lifting has weights to hold back.
  const title = level === "steady" && tone !== "strength" ? STEADY_TITLE[tone === "easy" ? "easy" : "intense"] : TITLE[level];
  return { level, title, text, offerEasy: level === "recover" && (tone === "strength" || session === "match_sim") };
}
